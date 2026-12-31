import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  In,
  IsNull,
  LessThanOrEqual,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import { decodeCursor, encodeCursor } from '../common/pagination/cursor.util';
import {
  buildKeysetWhere,
  KeysetColumn,
} from '../common/pagination/keyset.util';
import { splitPage } from '../common/pagination/paginate.util';
import { slugify } from '../common/utils/slugify.util';
import { VehicleModel } from './entities/vehicle-model.entity';
import { FuelType } from './enums/fuel-type.enum';

export interface VehicleLookupCriteria {
  brand: string;
  model: string;
  name?: string;
  year: number;
  engine: string;
  doors?: number;
  fuelType?: FuelType;
}

export interface VehiclePathLookupCriteria {
  make: string;
  model: string;
  year: number;
  fuelType: FuelType;
  engine: string;
  doors?: number;
}

export type VehicleModelSortOrder = 'newest' | 'oldest';

export interface VehicleModelPaginationCriteria {
  limit: number;
  cursor?: string;
  brand?: string;
  model?: string;
  name?: string;
  engine?: string;
  doors?: number;
  fuelType?: FuelType;
  hasImage?: boolean;
  sort?: VehicleModelSortOrder;
}

export interface VehicleCatalogPaginationCriteria {
  limit: number;
  cursor?: string;
}

export interface VehicleModelsCursorPage {
  items: VehicleModel[];
  nextCursor: string | null;
}

interface CatalogCursor {
  [key: string]: string | number;
  brand: string;
  model: string;
  yearFrom: number;
  id: string;
}

const ADMIN_NEWEST_KEYSET_COLUMNS: KeysetColumn[] = [
  { expr: 'vehicle_model.year_from', direction: 'DESC', param: 'yearFrom' },
  { expr: 'vehicle_model.brand', direction: 'ASC', param: 'brand' },
  { expr: 'vehicle_model.model', direction: 'ASC', param: 'model' },
  { expr: 'vehicle_model.id', direction: 'ASC', param: 'id' },
];

const ADMIN_OLDEST_KEYSET_COLUMNS: KeysetColumn[] = [
  { expr: 'vehicle_model.year_from', direction: 'ASC', param: 'yearFrom' },
  { expr: 'vehicle_model.brand', direction: 'ASC', param: 'brand' },
  { expr: 'vehicle_model.model', direction: 'ASC', param: 'model' },
  { expr: 'vehicle_model.id', direction: 'ASC', param: 'id' },
];

const CATALOG_KEYSET_COLUMNS: KeysetColumn[] = [
  { expr: 'vehicle_model.brand', direction: 'ASC', param: 'brand' },
  { expr: 'vehicle_model.model', direction: 'ASC', param: 'model' },
  { expr: 'vehicle_model.year_from', direction: 'ASC', param: 'yearFrom' },
  { expr: 'vehicle_model.id', direction: 'ASC', param: 'id' },
];

function cursorOf(vehicleModel: VehicleModel): CatalogCursor {
  return {
    brand: vehicleModel.brand,
    model: vehicleModel.model,
    yearFrom: vehicleModel.yearFrom,
    id: vehicleModel.id,
  };
}

@Injectable()
export class VehicleModelsRepository {
  constructor(
    @InjectRepository(VehicleModel)
    private readonly repository: Repository<VehicleModel>,
  ) {}

  findById(id: string): Promise<VehicleModel | null> {
    return this.repository.findOne({ where: { id } });
  }

  findByIds(ids: string[]): Promise<VehicleModel[]> {
    return this.repository.find({ where: { id: In(ids) } });
  }

  // Exact equality only: the group must not include partial matches.
  async findIdsByGroup(
    criteria: { name: string } | { brand: string; model: string },
  ): Promise<string[]> {
    const rows = await this.repository.find({
      where: criteria,
      order: { id: 'ASC' },
    });
    return rows.map((row) => row.id);
  }

  countAll(): Promise<number> {
    return this.repository.count();
  }

  async findByLookup(
    criteria: VehicleLookupCriteria,
  ): Promise<VehicleModel | null> {
    const { brand, model, name, year, engine, doors, fuelType } = criteria;
    const fuelTypeWhere = fuelType !== undefined ? { fuelType } : {};
    // An omitted name must match only rows stored without one. TypeORM drops
    // `undefined` conditions, so it would otherwise match any name.
    const identityWhere = {
      brand,
      model,
      name: name ?? IsNull(),
      engine,
      ...fuelTypeWhere,
    };

    const [openEnded, bounded] = await Promise.all([
      this.repository.find({
        where: {
          ...identityWhere,
          yearFrom: LessThanOrEqual(year),
          yearTo: IsNull(),
        },
        order: { id: 'ASC' },
      }),
      this.repository.find({
        where: {
          ...identityWhere,
          yearFrom: LessThanOrEqual(year),
          yearTo: MoreThanOrEqual(year),
        },
        order: { id: 'ASC' },
      }),
    ]);
    const matches = [...openEnded, ...bounded];

    if (doors === undefined) {
      return matches[0] ?? null;
    }

    // doors NULL means "unknown": it matches any requested door count, but an
    // exact match wins. A different known door count is not a match.
    return (
      matches.find((candidate) => candidate.doors === doors) ??
      matches.find((candidate) => candidate.doors === null) ??
      null
    );
  }

  async findByPathLookup(
    criteria: VehiclePathLookupCriteria,
  ): Promise<VehicleModel | null> {
    const { year, fuelType, doors } = criteria;
    const slugWhere = {
      brandSlug: slugify(criteria.make),
      modelSlug: slugify(criteria.model),
      engineSlug: slugify(criteria.engine),
      fuelType,
    };

    const [openEnded, bounded] = await Promise.all([
      this.repository.find({
        where: {
          ...slugWhere,
          yearFrom: LessThanOrEqual(year),
          yearTo: IsNull(),
        },
        order: { id: 'ASC' },
      }),
      this.repository.find({
        where: {
          ...slugWhere,
          yearFrom: LessThanOrEqual(year),
          yearTo: MoreThanOrEqual(year),
        },
        order: { id: 'ASC' },
      }),
    ]);

    const matches = [...openEnded, ...bounded];

    if (matches.length === 0) {
      return null;
    }

    if (doors !== undefined) {
      const doorsMatch = matches.find((candidate) => candidate.doors === doors);
      if (doorsMatch) {
        return doorsMatch;
      }
    }

    return matches[0];
  }

  create(data: Partial<VehicleModel>): VehicleModel {
    return this.repository.create(data);
  }

  save(
    vehicleModel: VehicleModel,
    manager?: EntityManager,
  ): Promise<VehicleModel> {
    const repository = manager
      ? manager.getRepository(VehicleModel)
      : this.repository;
    vehicleModel.brandSlug = slugify(vehicleModel.brand);
    vehicleModel.modelSlug = slugify(vehicleModel.model);
    vehicleModel.engineSlug = slugify(vehicleModel.engine);
    return repository.save(vehicleModel);
  }

  async findPaginated(
    criteria: VehicleModelPaginationCriteria,
  ): Promise<VehicleModelsCursorPage> {
    const {
      limit,
      cursor,
      brand,
      model,
      name,
      engine,
      doors,
      fuelType,
      hasImage,
      sort,
    } = criteria;
    const keysetColumns =
      sort === 'newest'
        ? ADMIN_NEWEST_KEYSET_COLUMNS
        : sort === 'oldest'
          ? ADMIN_OLDEST_KEYSET_COLUMNS
          : CATALOG_KEYSET_COLUMNS;

    const qb = this.repository
      .createQueryBuilder('vehicle_model')
      .take(limit + 1);
    keysetColumns.forEach((column, index) => {
      if (index === 0) {
        qb.orderBy(column.expr, column.direction);
      } else {
        qb.addOrderBy(column.expr, column.direction);
      }
    });

    if (brand) {
      qb.andWhere('vehicle_model.brand ILIKE :brand', { brand: `%${brand}%` });
    }
    if (model) {
      qb.andWhere('vehicle_model.model ILIKE :model', { model: `%${model}%` });
    }
    if (name) {
      qb.andWhere('vehicle_model.name ILIKE :name', { name: `%${name}%` });
    }
    if (engine) {
      qb.andWhere('vehicle_model.engine ILIKE :engine', {
        engine: `%${engine}%`,
      });
    }
    if (doors !== undefined) {
      qb.andWhere('vehicle_model.doors = :doors', { doors });
    }
    if (fuelType !== undefined) {
      qb.andWhere('vehicle_model.fuel_type = :fuelType', { fuelType });
    }
    if (hasImage === true) {
      qb.andWhere(
        "vehicle_model.image_url IS NOT NULL AND vehicle_model.image_url <> ''",
      );
    } else if (hasImage === false) {
      qb.andWhere(
        "(vehicle_model.image_url IS NULL OR vehicle_model.image_url = '')",
      );
    }
    if (cursor) {
      const { sql, params } = buildKeysetWhere(
        keysetColumns,
        decodeCursor<CatalogCursor>(cursor),
      );
      qb.andWhere(sql, params);
    }

    const rows = await qb.getMany();
    const { items, hasMore } = splitPage(rows, limit);
    const last = items[items.length - 1];
    const nextCursor = hasMore && last ? encodeCursor(cursorOf(last)) : null;
    return { items, nextCursor };
  }

  async findCatalogPaginated(
    criteria: VehicleCatalogPaginationCriteria,
  ): Promise<VehicleModelsCursorPage> {
    const { limit, cursor } = criteria;
    const qb = this.repository
      .createQueryBuilder('vehicle_model')
      .where('vehicle_model.fuel_type IS NOT NULL')
      .andWhere(
        `EXISTS (
          SELECT 1 FROM known_issues ki
          WHERE ki.vehicle_model_id = vehicle_model.id
            AND ki.deleted_at IS NULL
        )`,
      )
      .orderBy('vehicle_model.brand', 'ASC')
      .addOrderBy('vehicle_model.model', 'ASC')
      .addOrderBy('vehicle_model.year_from', 'ASC')
      .addOrderBy('vehicle_model.id', 'ASC')
      .take(limit + 1);

    if (cursor) {
      const { sql, params } = buildKeysetWhere(
        CATALOG_KEYSET_COLUMNS,
        decodeCursor<CatalogCursor>(cursor),
      );
      qb.andWhere(sql, params);
    }

    const rows = await qb.getMany();
    const { items, hasMore } = splitPage(rows, limit);
    const last = items[items.length - 1];
    const nextCursor = hasMore && last ? encodeCursor(cursorOf(last)) : null;
    return { items, nextCursor };
  }

  async softDelete(id: string): Promise<void> {
    await this.repository.softDelete(id);
  }
}
