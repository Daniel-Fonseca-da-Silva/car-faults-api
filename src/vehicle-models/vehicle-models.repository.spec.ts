import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In, IsNull, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { VehicleModel } from './entities/vehicle-model.entity';
import { FuelType } from './enums/fuel-type.enum';
import { VehicleModelsRepository } from './vehicle-models.repository';

describe('VehicleModelsRepository', () => {
  let vehicleModelsRepository: VehicleModelsRepository;
  let repository: {
    findOne: jest.Mock;
    find: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    findAndCount: jest.Mock;
    count: jest.Mock;
    softDelete: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let queryBuilder: {
    where: jest.Mock;
    andWhere: jest.Mock;
    orderBy: jest.Mock;
    addOrderBy: jest.Mock;
    take: jest.Mock;
    getMany: jest.Mock;
  };

  const criteria = {
    brand: 'Volkswagen',
    model: 'Polo',
    name: 'Polo 6N1',
    year: 2001,
    engine: '1.0',
  };

  beforeEach(async () => {
    queryBuilder = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn(),
    };
    repository = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      findAndCount: jest.fn(),
      count: jest.fn(),
      softDelete: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VehicleModelsRepository,
        {
          provide: getRepositoryToken(VehicleModel),
          useValue: repository,
        },
      ],
    }).compile();

    vehicleModelsRepository = module.get(VehicleModelsRepository);
  });

  it('should be defined', () => {
    expect(vehicleModelsRepository).toBeDefined();
  });

  describe('findById', () => {
    it('delegates to repository.findOne by id', async () => {
      const vehicleModel = { id: 'vm-1' } as VehicleModel;
      repository.findOne.mockResolvedValue(vehicleModel);

      const result = await vehicleModelsRepository.findById('vm-1');

      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'vm-1' },
      });
      expect(result).toBe(vehicleModel);
    });
  });

  describe('findByLookup', () => {
    const baseWhere = {
      brand: criteria.brand,
      model: criteria.model,
      engine: criteria.engine,
    };

    it('returns the open-ended match when found', async () => {
      const vehicleModel = { id: 'vm-1', doors: null } as VehicleModel;
      repository.find
        .mockResolvedValueOnce([vehicleModel])
        .mockResolvedValueOnce([]);

      const result = await vehicleModelsRepository.findByLookup(criteria);

      expect(result).toBe(vehicleModel);
    });

    it('falls back to a bounded-range match when no open-ended match exists', async () => {
      const vehicleModel = { id: 'vm-2', doors: null } as VehicleModel;
      repository.find
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([vehicleModel]);

      const result = await vehicleModelsRepository.findByLookup(criteria);

      expect(result).toBe(vehicleModel);
    });

    it('returns null when neither query matches', async () => {
      repository.find.mockResolvedValueOnce([]).mockResolvedValueOnce([]);

      const result = await vehicleModelsRepository.findByLookup(criteria);

      expect(result).toBeNull();
    });

    it('matches only rows stored without a name when the name is omitted', async () => {
      repository.find.mockResolvedValue([]);

      await vehicleModelsRepository.findByLookup({
        ...criteria,
        name: undefined,
      });

      expect(repository.find).toHaveBeenCalledWith({
        where: {
          ...baseWhere,
          name: IsNull(),
          yearFrom: LessThanOrEqual(criteria.year),
          yearTo: IsNull(),
        },
        order: { id: 'ASC' },
      });
    });

    it('matches brand, model, name and engine in both year ranges', async () => {
      repository.find.mockResolvedValue([]);

      await vehicleModelsRepository.findByLookup(criteria);

      expect(repository.find).toHaveBeenCalledWith({
        where: {
          ...baseWhere,
          name: criteria.name,
          yearFrom: LessThanOrEqual(criteria.year),
          yearTo: IsNull(),
        },
        order: { id: 'ASC' },
      });
      expect(repository.find).toHaveBeenCalledWith({
        where: {
          ...baseWhere,
          name: criteria.name,
          yearFrom: LessThanOrEqual(criteria.year),
          yearTo: MoreThanOrEqual(criteria.year),
        },
        order: { id: 'ASC' },
      });
    });

    it('prefers the exact door count over an unknown (NULL) one', async () => {
      const unknown = { id: 'vm-3', doors: null } as VehicleModel;
      const exact = { id: 'vm-4', doors: 5 } as VehicleModel;
      repository.find
        .mockResolvedValueOnce([unknown])
        .mockResolvedValueOnce([exact]);

      const result = await vehicleModelsRepository.findByLookup({
        ...criteria,
        doors: 5,
      });

      expect(result).toBe(exact);
    });

    it('accepts an unknown (NULL) door count when the requested count is not stored', async () => {
      const unknown = { id: 'vm-5', doors: null } as VehicleModel;
      repository.find
        .mockResolvedValueOnce([unknown])
        .mockResolvedValueOnce([]);

      const result = await vehicleModelsRepository.findByLookup({
        ...criteria,
        doors: 5,
      });

      expect(result).toBe(unknown);
    });

    it('does not return a different known door count', async () => {
      const threeDoor = { id: 'vm-6', doors: 3 } as VehicleModel;
      repository.find
        .mockResolvedValueOnce([threeDoor])
        .mockResolvedValueOnce([]);

      const result = await vehicleModelsRepository.findByLookup({
        ...criteria,
        doors: 5,
      });

      expect(result).toBeNull();
    });

    it('filters by fuelType when present in the criteria', async () => {
      repository.find.mockResolvedValue([]);

      await vehicleModelsRepository.findByLookup({
        ...criteria,
        fuelType: FuelType.DIESEL,
      });

      expect(repository.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            fuelType: FuelType.DIESEL,
          }) as unknown,
        }),
      );
    });
  });

  describe('create', () => {
    it('delegates to repository.create', () => {
      const data = { brand: 'Volkswagen' };
      const vehicleModel = { ...data } as VehicleModel;
      repository.create.mockReturnValue(vehicleModel);

      const result = vehicleModelsRepository.create(data);

      expect(repository.create).toHaveBeenCalledWith(data);
      expect(result).toBe(vehicleModel);
    });
  });

  describe('save', () => {
    const newVehicleModel = (): VehicleModel =>
      ({
        id: 'vm-1',
        brand: 'Citroën',
        model: 'C4 Picasso',
        engine: '1.6 HDi',
      }) as VehicleModel;

    it('derives brand, model and engine slugs before saving', async () => {
      const vehicleModel = newVehicleModel();
      repository.save.mockResolvedValue(vehicleModel);

      await vehicleModelsRepository.save(vehicleModel);

      expect(repository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          brandSlug: 'citroen',
          modelSlug: 'c4-picasso',
          engineSlug: '1-6-hdi',
        }),
      );
    });

    it('delegates to repository.save when no manager is given', async () => {
      const vehicleModel = newVehicleModel();
      repository.save.mockResolvedValue(vehicleModel);

      const result = await vehicleModelsRepository.save(vehicleModel);

      expect(repository.save).toHaveBeenCalledWith(vehicleModel);
      expect(result).toBe(vehicleModel);
    });

    it('saves through the given manager when provided', async () => {
      const vehicleModel = newVehicleModel();
      const managerRepository = {
        save: jest.fn().mockResolvedValue(vehicleModel),
      };
      const getRepository = jest.fn().mockReturnValue(managerRepository);
      const manager = { getRepository } as unknown as EntityManager;

      const result = await vehicleModelsRepository.save(vehicleModel, manager);

      expect(getRepository).toHaveBeenCalledWith(VehicleModel);
      expect(managerRepository.save).toHaveBeenCalledWith(vehicleModel);
      expect(repository.save).not.toHaveBeenCalled();
      expect(result).toBe(vehicleModel);
    });
  });

  describe('findPaginated', () => {
    it('orders by brand/model/yearFrom/id asc and takes limit+1 without brand/model filters', async () => {
      const vehicleModels = [
        { id: 'vm-1', brand: 'Volkswagen', model: 'Polo', yearFrom: 2001 },
      ] as VehicleModel[];
      queryBuilder.getMany.mockResolvedValue(vehicleModels);

      const result = await vehicleModelsRepository.findPaginated({
        limit: 20,
      });

      expect(repository.createQueryBuilder).toHaveBeenCalledWith(
        'vehicle_model',
      );
      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'vehicle_model.brand',
        'ASC',
      );
      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith(
        'vehicle_model.model',
        'ASC',
      );
      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith(
        'vehicle_model.year_from',
        'ASC',
      );
      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith(
        'vehicle_model.id',
        'ASC',
      );
      expect(queryBuilder.take).toHaveBeenCalledWith(21);
      expect(queryBuilder.andWhere).not.toHaveBeenCalled();
      expect(result).toEqual({ items: vehicleModels, nextCursor: null });
    });

    it('filters by brand and model', async () => {
      queryBuilder.getMany.mockResolvedValue([]);

      await vehicleModelsRepository.findPaginated({
        limit: 10,
        brand: 'Volkswagen',
        model: 'Polo',
      });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'vehicle_model.brand ILIKE :brand',
        { brand: '%Volkswagen%' },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'vehicle_model.model ILIKE :model',
        { model: '%Polo%' },
      );
    });

    it('filters to vehicle models with an image when hasImage is true', async () => {
      queryBuilder.getMany.mockResolvedValue([]);

      await vehicleModelsRepository.findPaginated({
        limit: 10,
        hasImage: true,
      });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        "vehicle_model.image_url IS NOT NULL AND vehicle_model.image_url <> ''",
      );
    });

    it('filters to vehicle models without an image when hasImage is false', async () => {
      queryBuilder.getMany.mockResolvedValue([]);

      await vehicleModelsRepository.findPaginated({
        limit: 10,
        hasImage: false,
      });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        "(vehicle_model.image_url IS NULL OR vehicle_model.image_url = '')",
      );
    });

    it('applies a keyset predicate when a cursor is given', async () => {
      queryBuilder.getMany.mockResolvedValue([]);
      const cursor = Buffer.from(
        JSON.stringify({
          brand: 'Volkswagen',
          model: 'Polo',
          yearFrom: 2001,
          id: 'vm-0',
        }),
        'utf8',
      ).toString('base64url');

      await vehicleModelsRepository.findPaginated({ limit: 10, cursor });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('vehicle_model.brand'),
        expect.objectContaining({ brand_cmp0: 'Volkswagen' }),
      );
    });

    it('returns an encoded nextCursor when there is a lookahead row', async () => {
      const vehicleModels = [
        { id: 'vm-1', brand: 'Volkswagen', model: 'Golf', yearFrom: 2015 },
        { id: 'vm-2', brand: 'Volkswagen', model: 'Polo', yearFrom: 2001 },
      ] as VehicleModel[];
      queryBuilder.getMany.mockResolvedValue(vehicleModels);

      const result = await vehicleModelsRepository.findPaginated({
        limit: 1,
      });

      expect(result.items).toHaveLength(1);
      expect(result.nextCursor).not.toBeNull();
    });
  });

  describe('findPaginated filters and sort', () => {
    it.each([
      ['newest', 'DESC'],
      ['oldest', 'ASC'],
    ] as const)(
      'sorts by model year first for sort=%s and keeps the keyset cursor',
      async (sort, direction) => {
        queryBuilder.getMany.mockResolvedValue([]);
        const cursor = Buffer.from(
          JSON.stringify({
            brand: 'Volkswagen',
            model: 'Polo',
            yearFrom: 2001,
            id: 'vm-0',
          }),
          'utf8',
        ).toString('base64url');

        await vehicleModelsRepository.findPaginated({
          limit: 10,
          sort,
          cursor,
        });

        expect(queryBuilder.orderBy).toHaveBeenCalledWith(
          'vehicle_model.year_from',
          direction,
        );
        expect(queryBuilder.addOrderBy).toHaveBeenCalledWith(
          'vehicle_model.brand',
          'ASC',
        );
        expect(queryBuilder.andWhere).toHaveBeenCalledWith(
          expect.stringContaining('vehicle_model.year_from'),
          expect.objectContaining({ yearFrom_cmp0: 2001 }),
        );
      },
    );

    it('filters by name and engine with partial matches', async () => {
      queryBuilder.getMany.mockResolvedValue([]);

      await vehicleModelsRepository.findPaginated({
        limit: 10,
        name: 'Polo 6N1',
        engine: '1.0',
      });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'vehicle_model.name ILIKE :name',
        { name: '%Polo 6N1%' },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'vehicle_model.engine ILIKE :engine',
        { engine: '%1.0%' },
      );
    });

    it('filters by exact door count and fuel type', async () => {
      queryBuilder.getMany.mockResolvedValue([]);

      await vehicleModelsRepository.findPaginated({
        limit: 10,
        doors: 5,
        fuelType: FuelType.DIESEL,
      });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'vehicle_model.doors = :doors',
        { doors: 5 },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'vehicle_model.fuel_type = :fuelType',
        { fuelType: FuelType.DIESEL },
      );
    });
  });

  describe('findIdsByGroup', () => {
    it('queries by exact name', async () => {
      repository.find.mockResolvedValue([{ id: 'vm-1' }, { id: 'vm-2' }]);

      const ids = await vehicleModelsRepository.findIdsByGroup({
        name: 'Polo 6N1',
      });

      expect(repository.find).toHaveBeenCalledWith({
        where: { name: 'Polo 6N1' },
        order: { id: 'ASC' },
      });
      expect(ids).toEqual(['vm-1', 'vm-2']);
    });

    it('queries by exact brand and model', async () => {
      repository.find.mockResolvedValue([]);

      await vehicleModelsRepository.findIdsByGroup({
        brand: 'Volkswagen',
        model: 'Polo',
      });

      expect(repository.find).toHaveBeenCalledWith({
        where: { brand: 'Volkswagen', model: 'Polo' },
        order: { id: 'ASC' },
      });
    });
  });

  describe('findByIds', () => {
    it('loads models whose id is in the list', async () => {
      repository.find.mockResolvedValue([{ id: 'vm-1' }]);

      const models = await vehicleModelsRepository.findByIds(['vm-1']);

      expect(repository.find).toHaveBeenCalledWith({
        where: { id: In(['vm-1']) },
      });
      expect(models).toEqual([{ id: 'vm-1' }]);
    });
  });

  describe('findByPathLookup', () => {
    const pathCriteria = {
      make: 'volkswagen',
      model: 'polo',
      year: 2001,
      fuelType: FuelType.DIESEL,
      engine: '1-0',
    };

    it('returns null when no candidate matches the slugs', async () => {
      repository.find.mockResolvedValueOnce([]).mockResolvedValueOnce([]);

      const result =
        await vehicleModelsRepository.findByPathLookup(pathCriteria);

      expect(result).toBeNull();
    });

    it('matches a candidate by slugified brand, model and engine', async () => {
      const vehicleModel = {
        id: 'vm-1',
        brand: 'Volkswagen',
        model: 'Polo',
        engine: '1.0',
        doors: null,
      } as VehicleModel;
      repository.find
        .mockResolvedValueOnce([vehicleModel])
        .mockResolvedValueOnce([]);

      const result =
        await vehicleModelsRepository.findByPathLookup(pathCriteria);

      expect(result).toBe(vehicleModel);
    });

    it('filters by slugified make, model and engine in the query', async () => {
      repository.find.mockResolvedValueOnce([]).mockResolvedValueOnce([]);

      await vehicleModelsRepository.findByPathLookup({
        ...pathCriteria,
        make: 'Volkswagen',
        model: 'Polo',
        engine: '1.0',
      });

      const slugWhere = {
        brandSlug: 'volkswagen',
        modelSlug: 'polo',
        engineSlug: '1-0',
        fuelType: FuelType.DIESEL,
      };
      expect(repository.find).toHaveBeenNthCalledWith(1, {
        where: {
          ...slugWhere,
          yearFrom: LessThanOrEqual(2001),
          yearTo: IsNull(),
        },
        order: { id: 'ASC' },
      });
      expect(repository.find).toHaveBeenNthCalledWith(2, {
        where: {
          ...slugWhere,
          yearFrom: LessThanOrEqual(2001),
          yearTo: MoreThanOrEqual(2001),
        },
        order: { id: 'ASC' },
      });
    });

    it('prefers an open-ended candidate over a bounded one', async () => {
      const openEnded = { id: 'vm-8', doors: null } as VehicleModel;
      const bounded = { id: 'vm-7', doors: null } as VehicleModel;
      repository.find
        .mockResolvedValueOnce([openEnded])
        .mockResolvedValueOnce([bounded]);

      const result =
        await vehicleModelsRepository.findByPathLookup(pathCriteria);

      expect(result).toBe(openEnded);
    });

    it('prefers the candidate matching doors when doors is given and multiple match', async () => {
      const threeDoor = {
        id: 'vm-3',
        brand: 'Volkswagen',
        model: 'Polo',
        engine: '1.0',
        doors: 3,
      } as VehicleModel;
      const fiveDoor = {
        id: 'vm-4',
        brand: 'Volkswagen',
        model: 'Polo',
        engine: '1.0',
        doors: 5,
      } as VehicleModel;
      repository.find
        .mockResolvedValueOnce([threeDoor, fiveDoor])
        .mockResolvedValueOnce([]);

      const result = await vehicleModelsRepository.findByPathLookup({
        ...pathCriteria,
        doors: 5,
      });

      expect(result).toBe(fiveDoor);
    });

    it('falls back to the first stable candidate when doors is given but no candidate matches it', async () => {
      const threeDoor = {
        id: 'vm-3',
        brand: 'Volkswagen',
        model: 'Polo',
        engine: '1.0',
        doors: 3,
      } as VehicleModel;
      repository.find
        .mockResolvedValueOnce([threeDoor])
        .mockResolvedValueOnce([]);

      const result = await vehicleModelsRepository.findByPathLookup({
        ...pathCriteria,
        doors: 5,
      });

      expect(result).toBe(threeDoor);
    });

    it('returns the first stable candidate when doors is omitted and multiple match', async () => {
      const first = {
        id: 'vm-5',
        brand: 'Volkswagen',
        model: 'Polo',
        engine: '1.0',
        doors: 3,
      } as VehicleModel;
      const second = {
        id: 'vm-6',
        brand: 'Volkswagen',
        model: 'Polo',
        engine: '1.0',
        doors: 5,
      } as VehicleModel;
      repository.find
        .mockResolvedValueOnce([first, second])
        .mockResolvedValueOnce([]);

      const result =
        await vehicleModelsRepository.findByPathLookup(pathCriteria);

      expect(result).toBe(first);
    });
  });

  describe('findCatalogPaginated', () => {
    it('filters to vehicle models with a non-null fuelType and takes limit+1', async () => {
      const vehicleModels = [
        { id: 'vm-1', brand: 'Volkswagen', model: 'Polo', yearFrom: 2001 },
      ] as VehicleModel[];
      queryBuilder.getMany.mockResolvedValue(vehicleModels);

      const result = await vehicleModelsRepository.findCatalogPaginated({
        limit: 20,
      });

      expect(queryBuilder.where).toHaveBeenCalledWith(
        'vehicle_model.fuel_type IS NOT NULL',
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('EXISTS'),
      );
      expect(queryBuilder.take).toHaveBeenCalledWith(21);
      expect(result).toEqual({ items: vehicleModels, nextCursor: null });
    });
  });

  describe('softDelete', () => {
    it('delegates to repository.softDelete', async () => {
      repository.softDelete.mockResolvedValue(undefined);

      await vehicleModelsRepository.softDelete('vm-1');

      expect(repository.softDelete).toHaveBeenCalledWith('vm-1');
    });
  });

  describe('countAll', () => {
    it('delegates to repository.count', async () => {
      repository.count.mockResolvedValue(8400);

      const result = await vehicleModelsRepository.countAll();

      expect(repository.count).toHaveBeenCalledWith();
      expect(result).toBe(8400);
    });
  });
});
