import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { resolveLimit } from '../common/pagination/cursor-query.dto';
import { KnownIssuesService } from '../known-issues/known-issues.service';
import { VehicleModelsService } from '../vehicle-models/vehicle-models.service';
import {
  AdminBulkUpdateVehicleImageDto,
  AdminBulkUpdateVehicleImageResponseDto,
} from './dto/bulk-update-vehicle-image.dto';
import { AdminCreateVehicleModelDto } from './dto/create-vehicle-model.dto';
import { AdminVehicleModelMatchQueryDto } from './dto/vehicle-model-match-query.dto';
import {
  AdminListVehicleModelsQueryDto,
  AdminVehicleModelSort,
} from './dto/list-vehicle-models-query.dto';
import { AdminUpdateVehicleModelDto } from './dto/update-vehicle-model.dto';
import { AdminVehicleModelDetailQueryDto } from './dto/vehicle-model-detail-query.dto';
import { AdminVehicleModelDetailResponseDto } from './dto/vehicle-model-detail-response.dto';
import {
  AdminVehicleModelListResponseDto,
  AdminVehicleModelResponseDto,
} from './dto/vehicle-model-admin-response.dto';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

@ApiTags('admin-vehicle-models')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin/vehicle-models')
export class AdminVehicleModelsController {
  constructor(
    private readonly vehicleModelsService: VehicleModelsService,
    private readonly knownIssuesService: KnownIssuesService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List vehicle models in the catalog' })
  @ApiOkResponse({ type: AdminVehicleModelListResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Admin access required' })
  @ApiBadRequestResponse({ description: 'Invalid cursor or validation failed' })
  async findAll(
    @Query() query: AdminListVehicleModelsQueryDto,
  ): Promise<AdminVehicleModelListResponseDto> {
    const limit = resolveLimit(query.limit, {
      default: DEFAULT_LIMIT,
      max: MAX_LIMIT,
    });
    const { items, nextCursor } = await this.vehicleModelsService.findPaginated(
      {
        limit,
        cursor: query.cursor,
        brand: query.brand,
        model: query.model,
        name: query.name,
        engine: query.engine,
        doors: query.doors,
        fuelType: query.fuelType,
        hasImage:
          query.hasImage === undefined ? undefined : query.hasImage === 'true',
        sort:
          query.sort === undefined
            ? undefined
            : query.sort === AdminVehicleModelSort.OLDEST
              ? 'oldest'
              : 'newest',
      },
    );
    return new AdminVehicleModelListResponseDto(items, nextCursor);
  }

  // Declared before ':id' so GET /match-ids is not read as a model id.
  @Get('match-ids')
  @ApiOperation({
    summary: 'List ids of vehicle models with an exact name or brand and model',
  })
  @ApiOkResponse({ type: [String] })
  @ApiBadRequestResponse({ description: 'Required value missing' })
  findMatchIds(
    @Query() query: AdminVehicleModelMatchQueryDto,
  ): Promise<string[]> {
    return this.vehicleModelsService.findIdsByMatch(
      query.by === 'name'
        ? { by: 'name', name: query.name ?? '' }
        : {
            by: 'model',
            brand: query.brand ?? '',
            model: query.model ?? '',
          },
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a vehicle model and its known issues' })
  @ApiOkResponse({ type: AdminVehicleModelDetailResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Admin access required' })
  @ApiNotFoundResponse({ description: 'Vehicle model not found' })
  async findOne(
    @Param('id') id: string,
    @Query() query: AdminVehicleModelDetailQueryDto,
  ): Promise<AdminVehicleModelDetailResponseDto> {
    const vehicleModel = await this.vehicleModelsService.findById(id);
    if (!vehicleModel) {
      throw new NotFoundException(`Vehicle model ${id} not found`);
    }

    const knownIssues = query.locale
      ? await this.knownIssuesService.findByVehicleModelIdAndLocale(
          id,
          query.locale,
        )
      : await this.knownIssuesService.findByVehicleModelId(id);

    return new AdminVehicleModelDetailResponseDto(vehicleModel, knownIssues);
  }

  @Post()
  @ApiOperation({ summary: 'Create a vehicle model' })
  @ApiOkResponse({ type: AdminVehicleModelResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Admin access required' })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  async create(
    @Body() dto: AdminCreateVehicleModelDto,
  ): Promise<AdminVehicleModelResponseDto> {
    const vehicleModel = await this.vehicleModelsService.create(dto);
    return new AdminVehicleModelResponseDto(vehicleModel);
  }

  // Declared before ':id' so PATCH /bulk-image is not read as a model id.
  @Patch('bulk-image')
  @ApiOperation({ summary: 'Set the same image on several vehicle models' })
  @ApiOkResponse({ type: AdminBulkUpdateVehicleImageResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Admin access required' })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiNotFoundResponse({ description: 'One or more vehicle models not found' })
  async bulkUpdateImage(
    @Body() dto: AdminBulkUpdateVehicleImageDto,
  ): Promise<AdminBulkUpdateVehicleImageResponseDto> {
    const updated = await this.vehicleModelsService.bulkSetImage(
      dto.ids,
      dto.imageUrl,
    );
    return { updated };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a vehicle model' })
  @ApiOkResponse({ type: AdminVehicleModelResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Admin access required' })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiNotFoundResponse({ description: 'Vehicle model not found' })
  async update(
    @Param('id') id: string,
    @Body() dto: AdminUpdateVehicleModelDto,
  ): Promise<AdminVehicleModelResponseDto> {
    const vehicleModel = await this.vehicleModelsService.update(id, dto);
    return new AdminVehicleModelResponseDto(vehicleModel);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft delete a vehicle model' })
  @ApiNoContentResponse({ description: 'Vehicle model removed' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Admin access required' })
  @ApiNotFoundResponse({ description: 'Vehicle model not found' })
  async remove(@Param('id') id: string): Promise<void> {
    await this.vehicleModelsService.softDelete(id);
  }
}
