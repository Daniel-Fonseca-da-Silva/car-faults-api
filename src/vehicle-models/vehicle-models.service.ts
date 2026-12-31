import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { buildLookupCacheKeysForVehicleModel } from '../lookups/lookup-cache-key.util';
import { errorMessage } from '../redis/redis-error.util';
import { VehicleModel } from './entities/vehicle-model.entity';
import {
  VehicleCatalogPaginationCriteria,
  VehicleLookupCriteria,
  VehicleModelPaginationCriteria,
  VehicleModelsCursorPage,
  VehicleModelsRepository,
  VehiclePathLookupCriteria,
} from './vehicle-models.repository';

export type PaginatedVehicleModels = VehicleModelsCursorPage;

@Injectable()
export class VehicleModelsService {
  private readonly logger = new Logger(VehicleModelsService.name);

  constructor(
    private readonly vehicleModelsRepository: VehicleModelsRepository,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  findById(id: string): Promise<VehicleModel | null> {
    return this.vehicleModelsRepository.findById(id);
  }

  countAll(): Promise<number> {
    return this.vehicleModelsRepository.countAll();
  }

  findByLookup(criteria: VehicleLookupCriteria): Promise<VehicleModel | null> {
    return this.vehicleModelsRepository.findByLookup(criteria);
  }

  findByPathLookup(
    criteria: VehiclePathLookupCriteria,
  ): Promise<VehicleModel | null> {
    return this.vehicleModelsRepository.findByPathLookup(criteria);
  }

  create(
    data: Partial<VehicleModel>,
    manager?: EntityManager,
  ): Promise<VehicleModel> {
    const vehicleModel = this.vehicleModelsRepository.create(data);
    return this.vehicleModelsRepository.save(vehicleModel, manager);
  }

  findPaginated(
    criteria: VehicleModelPaginationCriteria,
  ): Promise<PaginatedVehicleModels> {
    return this.vehicleModelsRepository.findPaginated(criteria);
  }

  findCatalogPaginated(
    criteria: VehicleCatalogPaginationCriteria,
  ): Promise<PaginatedVehicleModels> {
    return this.vehicleModelsRepository.findCatalogPaginated(criteria);
  }

  async update(id: string, data: Partial<VehicleModel>): Promise<VehicleModel> {
    const vehicleModel = await this.vehicleModelsRepository.findById(id);
    if (!vehicleModel) {
      throw new NotFoundException(`Vehicle model ${id} not found`);
    }

    Object.assign(vehicleModel, data);
    const saved = await this.vehicleModelsRepository.save(vehicleModel);
    await this.evictLookupCache(saved);
    return saved;
  }

  /**
   * Ids of every vehicle model with exactly this name, or exactly this brand
   * and model. Blank values are rejected, and a null name never matches
   * because SQL equality never holds for NULL.
   */
  async findIdsByMatch(
    criteria:
      | { by: 'name'; name: string }
      | { by: 'model'; brand: string; model: string },
  ): Promise<string[]> {
    if (criteria.by === 'name') {
      const name = criteria.name?.trim();
      if (!name) {
        throw new BadRequestException('name is required to match by name');
      }
      return this.vehicleModelsRepository.findIdsByGroup({ name });
    }

    const brand = criteria.brand?.trim();
    const model = criteria.model?.trim();
    if (!brand || !model) {
      throw new BadRequestException(
        'brand and model are required to match by model',
      );
    }
    return this.vehicleModelsRepository.findIdsByGroup({ brand, model });
  }

  /**
   * Sets the same image on every given model. Fails without writing anything
   * when an id does not exist, so the admin never acts on a stale selection.
   */
  async bulkSetImage(ids: string[], imageUrl: string | null): Promise<number> {
    const uniqueIds = [...new Set(ids)];
    const models = await this.vehicleModelsRepository.findByIds(uniqueIds);
    if (models.length !== uniqueIds.length) {
      throw new NotFoundException('One or more vehicle models not found');
    }

    for (const vehicleModel of models) {
      vehicleModel.imageUrl = imageUrl;
      await this.vehicleModelsRepository.save(vehicleModel);
    }
    await Promise.all(
      models.map((vehicleModel) => this.evictLookupCache(vehicleModel)),
    );
    return models.length;
  }

  async softDelete(id: string): Promise<void> {
    const vehicleModel = await this.vehicleModelsRepository.findById(id);
    if (!vehicleModel) {
      throw new NotFoundException(`Vehicle model ${id} not found`);
    }

    await this.vehicleModelsRepository.softDelete(id);
    await this.evictLookupCache(vehicleModel);
  }

  private async evictLookupCache(vehicleModel: VehicleModel): Promise<void> {
    const keys = buildLookupCacheKeysForVehicleModel(vehicleModel);
    await Promise.all(
      keys.map(async (key) => {
        try {
          await this.cache.del(key);
        } catch (err) {
          this.logger.warn(
            `Cache invalidation failed for key ${key}: ${errorMessage(err)}`,
          );
        }
      }),
    );
  }
}
