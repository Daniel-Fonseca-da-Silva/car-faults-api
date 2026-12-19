import { ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Request } from 'express';
import { lastValueFrom, toArray } from 'rxjs';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { User } from '../users/entities/user.entity';
import { FuelType } from '../vehicle-models/enums/fuel-type.enum';
import { LookupByPathQueryDto } from './dto/lookup-by-path-query.dto';
import { LookupQueryDto } from './dto/lookup-query.dto';
import { LookupResponseDto } from './dto/lookup-response.dto';
import { LookupsController } from './lookups.controller';
import { LookupRequestContext, LookupsService } from './lookups.service';

describe('LookupsController', () => {
  let lookupsController: LookupsController;
  let lookupsService: { lookup: jest.Mock; lookupByPath: jest.Mock };
  let activityLogService: { recordSearch: jest.Mock };

  const user = { id: 'user-1' } as User;
  const req = { user } as unknown as Request;
  const anonymousReq = { user: null } as unknown as Request;

  const query: LookupQueryDto = {
    brand: 'Volkswagen',
    model: 'Polo',
    name: 'Polo 6N1',
    year: 2001,
    engine: '1.0',
    fuelType: FuelType.DIESEL,
  };
  const response = {
    vehicle: {},
    knownIssues: [],
  } as unknown as LookupResponseDto;

  beforeEach(async () => {
    lookupsService = { lookup: jest.fn(), lookupByPath: jest.fn() };
    activityLogService = {
      recordSearch: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [LookupsController],
      providers: [
        { provide: LookupsService, useValue: lookupsService },
        { provide: ActivityLogService, useValue: activityLogService },
      ],
    })
      .overrideGuard(OptionalJwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    lookupsController = module.get(LookupsController);
  });

  it('should be defined', () => {
    expect(lookupsController).toBeDefined();
  });

  describe('lookup', () => {
    it('delegates to the service and returns its result', async () => {
      lookupsService.lookup.mockResolvedValue(response);

      const result = await lookupsController.lookup(anonymousReq, query);

      expect(lookupsService.lookup).toHaveBeenCalledWith(query, {
        clientType: 'web',
        clientIp: undefined,
        turnstileToken: undefined,
      });
      expect(result).toBe(response);
    });

    it('forwards the x-turnstile-token header to the service', async () => {
      lookupsService.lookup.mockResolvedValue(response);

      await lookupsController.lookup(anonymousReq, query, 'turnstile-token');

      expect(lookupsService.lookup).toHaveBeenCalledWith(query, {
        clientType: 'web',
        clientIp: undefined,
        turnstileToken: 'turnstile-token',
      });
    });

    it('does not record a search when the request is anonymous', async () => {
      lookupsService.lookup.mockResolvedValue(response);

      await lookupsController.lookup(anonymousReq, query);

      expect(activityLogService.recordSearch).not.toHaveBeenCalled();
    });

    it('records a search with the lookup criteria for an authenticated user', async () => {
      lookupsService.lookup.mockResolvedValue(response);

      await lookupsController.lookup(req, query);

      expect(activityLogService.recordSearch).toHaveBeenCalledWith('user-1', {
        brand: 'Volkswagen',
        model: 'Polo',
        year: 2001,
        engine: '1.0',
        fuelType: FuelType.DIESEL,
      });
    });

    it('includes doors in the search metadata when present', async () => {
      lookupsService.lookup.mockResolvedValue(response);

      await lookupsController.lookup(req, { ...query, doors: 3 });

      expect(activityLogService.recordSearch).toHaveBeenCalledWith('user-1', {
        brand: 'Volkswagen',
        model: 'Polo',
        year: 2001,
        engine: '1.0',
        fuelType: FuelType.DIESEL,
        doors: 3,
      });
    });
  });

  describe('lookupStream', () => {
    it('emits each stage as it happens, then done', async () => {
      lookupsService.lookup.mockImplementation(
        (_query: LookupQueryDto, context: LookupRequestContext) => {
          context.onStage?.({ stage: 'cache', step: 1, total: 4 });
          context.onStage?.({ stage: 'database', step: 2, total: 4 });
          return Promise.resolve(response);
        },
      );

      const events = await lastValueFrom(
        lookupsController.lookupStream(anonymousReq, query).pipe(toArray()),
      );

      expect(events.map((event) => event.data)).toEqual([
        { type: 'stage', stage: 'cache', step: 1, total: 4 },
        { type: 'stage', stage: 'database', step: 2, total: 4 },
        { type: 'done' },
      ]);
      expect(activityLogService.recordSearch).not.toHaveBeenCalled();
    });

    it('records the search for an authenticated user once the lookup succeeds', async () => {
      lookupsService.lookup.mockResolvedValue(response);

      await lastValueFrom(
        lookupsController.lookupStream(req, query).pipe(toArray()),
      );

      expect(activityLogService.recordSearch).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ brand: 'Volkswagen', model: 'Polo' }),
      );
    });

    it('sends the HTTP status of a failed lookup as an error event', async () => {
      lookupsService.lookup.mockRejectedValue(
        new ForbiddenException('Turnstile failed'),
      );

      const events = await lastValueFrom(
        lookupsController.lookupStream(anonymousReq, query).pipe(toArray()),
      );

      expect(events.map((event) => event.data)).toEqual([
        { type: 'error', status: 403 },
      ]);
    });

    it('sends 500 for an unexpected failure', async () => {
      lookupsService.lookup.mockRejectedValue(new Error('boom'));

      const events = await lastValueFrom(
        lookupsController.lookupStream(anonymousReq, query).pipe(toArray()),
      );

      expect(events.map((event) => event.data)).toEqual([
        { type: 'error', status: 500 },
      ]);
    });
  });

  describe('lookupByPath', () => {
    const pathQuery: LookupByPathQueryDto = {
      make: 'volkswagen',
      model: 'polo',
      year: 2001,
      fuelType: FuelType.DIESEL,
      engine: '1-0',
    };

    it('delegates to the service and returns its result', async () => {
      lookupsService.lookupByPath.mockResolvedValue(response);

      const result = await lookupsController.lookupByPath(pathQuery);

      expect(lookupsService.lookupByPath).toHaveBeenCalledWith(pathQuery);
      expect(result).toBe(response);
    });
  });
});
