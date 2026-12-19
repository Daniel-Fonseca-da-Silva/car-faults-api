import {
  Controller,
  Get,
  Headers,
  HttpException,
  Logger,
  MessageEvent,
  Query,
  Req,
  Sse,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import {
  resolveClientType,
  X_CLIENT_HEADER,
} from '../common/client/client.constants';
import {
  lookupsThrottlerOptions,
  THROTTLER_DEFAULT_NAME,
} from '../common/throttler/throttler-options.factory';
import { User } from '../users/entities/user.entity';
import { LookupByPathQueryDto } from './dto/lookup-by-path-query.dto';
import { LookupQueryDto } from './dto/lookup-query.dto';
import { LookupResponseDto } from './dto/lookup-response.dto';
import { LookupsService } from './lookups.service';

const TURNSTILE_TOKEN_HEADER = 'x-turnstile-token';

@ApiTags('lookups')
@Controller('lookups')
@Throttle({ [THROTTLER_DEFAULT_NAME]: lookupsThrottlerOptions })
export class LookupsController {
  private readonly logger = new Logger(LookupsController.name);

  constructor(
    private readonly lookupsService: LookupsService,
    private readonly activityLogService: ActivityLogService,
  ) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Look up known issues and tech specs for a vehicle',
    description:
      'A Turnstile token is only required when the lookup is not already cached or persisted (i.e. it would trigger AI generation), and only for non-mobile clients. Mobile clients (X-Client: mobile) skip Turnstile on the AI-generation path and are rate-limited instead.',
  })
  @ApiHeader({
    name: TURNSTILE_TOKEN_HEADER,
    required: false,
    description:
      'Cloudflare Turnstile token, required for the AI-generation path (ignored for mobile clients)',
  })
  @ApiHeader({
    name: X_CLIENT_HEADER,
    required: false,
    description:
      'Set to "mobile" by the Flutter app to bypass Turnstile on the AI-generation path; subject to a dedicated rate limit instead',
  })
  @ApiOkResponse({ type: LookupResponseDto })
  @ApiForbiddenResponse({
    description:
      'Missing or invalid Turnstile token for the AI-generation path',
  })
  async lookup(
    @Req() req: Request,
    @Query() query: LookupQueryDto,
    @Headers(TURNSTILE_TOKEN_HEADER) turnstileToken?: string,
    @Headers(X_CLIENT_HEADER) clientHeader?: string,
  ): Promise<LookupResponseDto> {
    const result = await this.lookupsService.lookup(query, {
      clientType: resolveClientType(clientHeader),
      clientIp: req.ip,
      turnstileToken,
    });

    const user = req.user as User | null;
    if (user) {
      void this.activityLogService.recordSearch(
        user.id,
        this.buildSearchMetadata(query),
      );
    }

    return result;
  }

  /**
   * Same lookup as GET /lookups, streamed as server-sent events so the caller
   * can show the stages that really run. Events:
   * - `stage`: { type, stage, step, total } as the lookup advances
   * - `done`: { type } once the lookup succeeded and is persisted
   * - `error`: { type, status } with the HTTP status GET /lookups would return
   *
   * Errors are sent as events because the stream is already open (200) by the
   * time the lookup can fail.
   */
  @Sse('stream')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Look up a vehicle with progress events (server-sent events)',
    description:
      'Same rules as GET /lookups (Turnstile, rate limits, AI path). The response is an event stream: `stage` events, then `done` or `error`.',
  })
  @ApiHeader({
    name: TURNSTILE_TOKEN_HEADER,
    required: false,
    description:
      'Cloudflare Turnstile token, required for the AI-generation path (ignored for mobile clients)',
  })
  lookupStream(
    @Req() req: Request,
    @Query() query: LookupQueryDto,
    @Headers(TURNSTILE_TOKEN_HEADER) turnstileToken?: string,
    @Headers(X_CLIENT_HEADER) clientHeader?: string,
  ): Observable<MessageEvent> {
    const user = req.user as User | null;

    return new Observable<MessageEvent>((subscriber) => {
      const run = async (): Promise<void> => {
        try {
          await this.lookupsService.lookup(query, {
            clientType: resolveClientType(clientHeader),
            clientIp: req.ip,
            turnstileToken,
            onStage: (progress) =>
              subscriber.next({ data: { type: 'stage', ...progress } }),
          });

          if (user) {
            void this.activityLogService.recordSearch(
              user.id,
              this.buildSearchMetadata(query),
            );
          }
          subscriber.next({ data: { type: 'done' } });
        } catch (error) {
          const status =
            error instanceof HttpException ? error.getStatus() : 500;
          if (status === 500) {
            this.logger.error('Streamed lookup failed', error as Error);
          }
          subscriber.next({ data: { type: 'error', status } });
        } finally {
          subscriber.complete();
        }
      };

      void run();
    });
  }

  @Get('by-path')
  @ApiOperation({
    summary:
      'Look up known issues and tech specs for a vehicle by its canonical URL slugs',
    description:
      'Public, read-only lookup used by the path-based vehicle page and by shared/indexed links. Never triggers AI generation and does not require a Turnstile token.',
  })
  @ApiOkResponse({ type: LookupResponseDto })
  async lookupByPath(
    @Query() query: LookupByPathQueryDto,
  ): Promise<LookupResponseDto> {
    return this.lookupsService.lookupByPath(query);
  }

  private buildSearchMetadata(query: LookupQueryDto): Record<string, unknown> {
    return {
      brand: query.brand,
      model: query.model,
      year: query.year,
      engine: query.engine,
      fuelType: query.fuelType,
      ...(query.doors !== undefined ? { doors: query.doors } : {}),
    };
  }
}
