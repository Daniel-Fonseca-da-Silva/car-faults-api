import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { EntityManager } from 'typeorm';
import { VehicleModel } from './entities/vehicle-model.entity';
import { FuelType } from './enums/fuel-type.enum';
import { VehicleModelsRepository } from './vehicle-models.repository';
import { VehicleModelsService } from './vehicle-models.service';

describe('VehicleModelsService', () => {
  let vehicleModelsService: VehicleModelsService;
  let vehicleModelsRepository: {
    findById: jest.Mock;
    findByLookup: jest.Mock;
    findByPathLookup: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    findPaginated: jest.Mock;
    findCatalogPaginated: jest.Mock;
    softDelete: jest.Mock;
    countAll: jest.Mock;
    findByIds: jest.Mock;
    findIdsByGroup: jest.Mock;
  };
  let cache: { del: jest.Mock };

  const criteria = {
    brand: 'Volkswagen',
    model: 'Polo',
    name: 'Polo 6N1',
    year: 2001,
    engine: '1.0',
  };

  const buildVehicleModel = (
    overrides: Partial<VehicleModel> = {},
  ): VehicleModel =>
    ({
      id: 'vm-1',
      brand: 'Volkswagen',
      model: 'Polo',
      yearFrom: 2001,
      yearTo: 2001,
      engine: '1.0',
      doors: null,
      fuelType: null,
      ...overrides,
    }) as VehicleModel;

  beforeEach(async () => {
    vehicleModelsRepository = {
      findById: jest.fn(),
      findByLookup: jest.fn(),
      findByPathLookup: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      findPaginated: jest.fn(),
      findCatalogPaginated: jest.fn(),
      softDelete: jest.fn(),
      countAll: jest.fn(),
      findByIds: jest.fn(),
      findIdsByGroup: jest.fn(),
    };
    cache = { del: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VehicleModelsService,
        {
          provide: VehicleModelsRepository,
          useValue: vehicleModelsRepository,
        },
        { provide: CACHE_MANAGER, useValue: cache },
      ],
    }).compile();

    vehicleModelsService = module.get(VehicleModelsService);
  });

  it('should be defined', () => {
    expect(vehicleModelsService).toBeDefined();
  });

  describe('findById', () => {
    it('delegates to the repository', async () => {
      const vehicleModel = { id: 'vm-1' } as VehicleModel;
      vehicleModelsRepository.findById.mockResolvedValue(vehicleModel);

      const result = await vehicleModelsService.findById('vm-1');

      expect(vehicleModelsRepository.findById).toHaveBeenCalledWith('vm-1');
      expect(result).toBe(vehicleModel);
    });

    it('returns null when there is no match', async () => {
      vehicleModelsRepository.findById.mockResolvedValue(null);

      const result = await vehicleModelsService.findById('vm-1');

      expect(result).toBeNull();
    });
  });

  describe('findByLookup', () => {
    it('delegates to the repository', async () => {
      const vehicleModel = { id: 'vm-1' } as VehicleModel;
      vehicleModelsRepository.findByLookup.mockResolvedValue(vehicleModel);

      const result = await vehicleModelsService.findByLookup(criteria);

      expect(vehicleModelsRepository.findByLookup).toHaveBeenCalledWith(
        criteria,
      );
      expect(result).toBe(vehicleModel);
    });

    it('returns null when there is no match', async () => {
      vehicleModelsRepository.findByLookup.mockResolvedValue(null);

      const result = await vehicleModelsService.findByLookup(criteria);

      expect(result).toBeNull();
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

    it('delegates to the repository', async () => {
      const vehicleModel = buildVehicleModel();
      vehicleModelsRepository.findByPathLookup.mockResolvedValue(vehicleModel);

      const result = await vehicleModelsService.findByPathLookup(pathCriteria);

      expect(vehicleModelsRepository.findByPathLookup).toHaveBeenCalledWith(
        pathCriteria,
      );
      expect(result).toBe(vehicleModel);
    });

    it('returns null when there is no match', async () => {
      vehicleModelsRepository.findByPathLookup.mockResolvedValue(null);

      const result = await vehicleModelsService.findByPathLookup(pathCriteria);

      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('creates and saves the vehicle model using the given manager', async () => {
      const data = { brand: 'Volkswagen' };
      const created = { ...data } as VehicleModel;
      const saved = { ...created, id: 'vm-1' };
      const manager = {} as EntityManager;
      vehicleModelsRepository.create.mockReturnValue(created);
      vehicleModelsRepository.save.mockResolvedValue(saved);

      const result = await vehicleModelsService.create(data, manager);

      expect(vehicleModelsRepository.create).toHaveBeenCalledWith(data);
      expect(vehicleModelsRepository.save).toHaveBeenCalledWith(
        created,
        manager,
      );
      expect(result).toBe(saved);
    });

    it('creates and saves the vehicle model without a manager', async () => {
      const data = { brand: 'Volkswagen' };
      const created = { ...data } as VehicleModel;
      const saved = { ...created, id: 'vm-1' };
      vehicleModelsRepository.create.mockReturnValue(created);
      vehicleModelsRepository.save.mockResolvedValue(saved);

      const result = await vehicleModelsService.create(data);

      expect(vehicleModelsRepository.save).toHaveBeenCalledWith(
        created,
        undefined,
      );
      expect(result).toBe(saved);
    });
  });

  describe('findPaginated', () => {
    it('delegates to the repository', async () => {
      const items = [buildVehicleModel()];
      vehicleModelsRepository.findPaginated.mockResolvedValue({
        items,
        nextCursor: null,
      });

      const result = await vehicleModelsService.findPaginated({
        limit: 20,
      });

      expect(vehicleModelsRepository.findPaginated).toHaveBeenCalledWith({
        limit: 20,
      });
      expect(result).toEqual({ items, nextCursor: null });
    });
  });

  describe('findIdsByMatch', () => {
    it('matches by exact name', async () => {
      vehicleModelsRepository.findIdsByGroup.mockResolvedValue([
        'vm-1',
        'vm-2',
      ]);

      const ids = await vehicleModelsService.findIdsByMatch({
        by: 'name',
        name: ' Polo 6N1 ',
      });

      expect(vehicleModelsRepository.findIdsByGroup).toHaveBeenCalledWith({
        name: 'Polo 6N1',
      });
      expect(ids).toEqual(['vm-1', 'vm-2']);
    });

    it('rejects a blank name without querying', async () => {
      await expect(
        vehicleModelsService.findIdsByMatch({ by: 'name', name: '   ' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(vehicleModelsRepository.findIdsByGroup).not.toHaveBeenCalled();
    });

    it('matches by exact brand and model', async () => {
      vehicleModelsRepository.findIdsByGroup.mockResolvedValue(['vm-1']);

      await vehicleModelsService.findIdsByMatch({
        by: 'model',
        brand: 'Volkswagen',
        model: 'Polo',
      });

      expect(vehicleModelsRepository.findIdsByGroup).toHaveBeenCalledWith({
        brand: 'Volkswagen',
        model: 'Polo',
      });
    });

    it('rejects a model match when brand or model is missing', async () => {
      await expect(
        vehicleModelsService.findIdsByMatch({
          by: 'model',
          brand: 'Volkswagen',
          model: '',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(vehicleModelsRepository.findIdsByGroup).not.toHaveBeenCalled();
    });
  });

  describe('bulkSetImage', () => {
    it('sets the image on every model and evicts each lookup cache', async () => {
      const first = buildVehicleModel({ id: 'vm-1' });
      const second = buildVehicleModel({ id: 'vm-2' });
      vehicleModelsRepository.findByIds.mockResolvedValue([first, second]);
      vehicleModelsRepository.save.mockImplementation((m: unknown) =>
        Promise.resolve(m),
      );

      const updated = await vehicleModelsService.bulkSetImage(
        ['vm-1', 'vm-2'],
        'https://cdn.example.com/vehicle-images/polo.jpg',
      );

      expect(updated).toBe(2);
      expect(first.imageUrl).toBe(
        'https://cdn.example.com/vehicle-images/polo.jpg',
      );
      expect(second.imageUrl).toBe(
        'https://cdn.example.com/vehicle-images/polo.jpg',
      );
      expect(vehicleModelsRepository.save).toHaveBeenCalledTimes(2);
      expect(cache.del).toHaveBeenCalled();
    });

    it('deduplicates ids before querying', async () => {
      vehicleModelsRepository.findByIds.mockResolvedValue([
        buildVehicleModel({ id: 'vm-1' }),
      ]);
      vehicleModelsRepository.save.mockImplementation((m: unknown) =>
        Promise.resolve(m),
      );

      const updated = await vehicleModelsService.bulkSetImage(
        ['vm-1', 'vm-1'],
        null,
      );

      expect(vehicleModelsRepository.findByIds).toHaveBeenCalledWith(['vm-1']);
      expect(updated).toBe(1);
    });

    it('writes nothing when one of the ids does not exist', async () => {
      vehicleModelsRepository.findByIds.mockResolvedValue([
        buildVehicleModel({ id: 'vm-1' }),
      ]);

      await expect(
        vehicleModelsService.bulkSetImage(['vm-1', 'vm-missing'], null),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(vehicleModelsRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('findCatalogPaginated', () => {
    it('delegates to the repository', async () => {
      const items = [buildVehicleModel({ fuelType: FuelType.DIESEL })];
      vehicleModelsRepository.findCatalogPaginated.mockResolvedValue({
        items,
        nextCursor: null,
      });

      const result = await vehicleModelsService.findCatalogPaginated({
        limit: 20,
      });

      expect(vehicleModelsRepository.findCatalogPaginated).toHaveBeenCalledWith(
        { limit: 20 },
      );
      expect(result).toEqual({ items, nextCursor: null });
    });
  });

  describe('update', () => {
    it('updates the vehicle model and evicts the lookup cache', async () => {
      const vehicleModel = buildVehicleModel();
      vehicleModelsRepository.findById.mockResolvedValue(vehicleModel);
      vehicleModelsRepository.save.mockImplementation((entity: VehicleModel) =>
        Promise.resolve(entity),
      );

      const result = await vehicleModelsService.update('vm-1', {
        name: 'Polo 6N1',
      });

      expect(result.name).toBe('Polo 6N1');
      expect(cache.del).toHaveBeenCalled();
    });

    it('throws NotFoundException when the vehicle model does not exist', async () => {
      vehicleModelsRepository.findById.mockResolvedValue(null);

      await expect(
        vehicleModelsService.update('missing', { name: 'x' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('softDelete', () => {
    it('soft deletes the vehicle model and evicts the lookup cache', async () => {
      const vehicleModel = buildVehicleModel();
      vehicleModelsRepository.findById.mockResolvedValue(vehicleModel);
      vehicleModelsRepository.softDelete.mockResolvedValue(undefined);

      await vehicleModelsService.softDelete('vm-1');

      expect(vehicleModelsRepository.softDelete).toHaveBeenCalledWith('vm-1');
      expect(cache.del).toHaveBeenCalled();
    });

    it('throws NotFoundException when the vehicle model does not exist', async () => {
      vehicleModelsRepository.findById.mockResolvedValue(null);

      await expect(vehicleModelsService.softDelete('missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('countAll', () => {
    it('delegates to the repository', async () => {
      vehicleModelsRepository.countAll.mockResolvedValue(8400);

      const result = await vehicleModelsService.countAll();

      expect(vehicleModelsRepository.countAll).toHaveBeenCalledWith();
      expect(result).toBe(8400);
    });
  });
});
