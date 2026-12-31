import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { LookupLocale } from '../common/enums/lookup-locale.enum';
import { KnownIssue } from '../known-issues/entities/known-issue.entity';
import { KnownIssuesService } from '../known-issues/known-issues.service';
import { VehicleModel } from '../vehicle-models/entities/vehicle-model.entity';
import { FuelType } from '../vehicle-models/enums/fuel-type.enum';
import { VehicleModelsService } from '../vehicle-models/vehicle-models.service';
import { AdminVehicleModelsController } from './admin-vehicle-models.controller';
import { AdminVehicleModelSort } from './dto/list-vehicle-models-query.dto';

describe('AdminVehicleModelsController', () => {
  let controller: AdminVehicleModelsController;
  let vehicleModelsService: {
    findPaginated: jest.Mock;
    findIdsByMatch: jest.Mock;
    bulkSetImage: jest.Mock;
    findById: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    softDelete: jest.Mock;
  };
  let knownIssuesService: {
    findByVehicleModelId: jest.Mock;
    findByVehicleModelIdAndLocale: jest.Mock;
  };

  const vehicleModel = { id: 'vm-1', brand: 'Volkswagen' } as VehicleModel;

  beforeEach(async () => {
    vehicleModelsService = {
      findPaginated: jest.fn(),
      findIdsByMatch: jest.fn(),
      bulkSetImage: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      softDelete: jest.fn(),
    };
    knownIssuesService = {
      findByVehicleModelId: jest.fn(),
      findByVehicleModelIdAndLocale: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminVehicleModelsController],
      providers: [
        { provide: VehicleModelsService, useValue: vehicleModelsService },
        { provide: KnownIssuesService, useValue: knownIssuesService },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(AdminGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(AdminVehicleModelsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findAll', () => {
    it('paginates using the default limit when omitted', async () => {
      vehicleModelsService.findPaginated.mockResolvedValue({
        items: [vehicleModel],
        nextCursor: null,
      });

      const result = await controller.findAll({});

      expect(vehicleModelsService.findPaginated).toHaveBeenCalledWith({
        limit: 20,
        cursor: undefined,
        brand: undefined,
        model: undefined,
      });
      expect(result.nextCursor).toBeNull();
      expect(result.items).toHaveLength(1);
    });

    it('clamps limit to the maximum and passes through the cursor', async () => {
      vehicleModelsService.findPaginated.mockResolvedValue({
        items: [],
        nextCursor: 'next-cursor',
      });

      const result = await controller.findAll({
        limit: 500,
        cursor: 'abc',
      });

      expect(vehicleModelsService.findPaginated).toHaveBeenCalledWith({
        limit: 100,
        cursor: 'abc',
        brand: undefined,
        model: undefined,
      });
      expect(result.nextCursor).toBe('next-cursor');
    });

    it.each([
      ['true', true],
      ['false', false],
    ] as const)(
      'maps hasImage=%s to a boolean filter',
      async (hasImage, expected) => {
        vehicleModelsService.findPaginated.mockResolvedValue({
          items: [],
          nextCursor: null,
        });

        await controller.findAll({ hasImage });

        expect(vehicleModelsService.findPaginated).toHaveBeenCalledWith(
          expect.objectContaining({ hasImage: expected }),
        );
      },
    );
  });

  describe('findAll filters and sort', () => {
    it('forwards name, engine, doors and fuel type filters', async () => {
      vehicleModelsService.findPaginated.mockResolvedValue({
        items: [],
        nextCursor: null,
      });

      await controller.findAll({
        name: 'Polo 6N1',
        engine: '1.0',
        doors: 3,
        fuelType: FuelType.DIESEL,
      });

      expect(vehicleModelsService.findPaginated).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Polo 6N1',
          engine: '1.0',
          doors: 3,
          fuelType: FuelType.DIESEL,
        }),
      );
    });

    it.each([
      [AdminVehicleModelSort.NEWEST, 'newest'],
      [AdminVehicleModelSort.OLDEST, 'oldest'],
    ] as const)('maps sort=%s to %s', async (sort, expected) => {
      vehicleModelsService.findPaginated.mockResolvedValue({
        items: [],
        nextCursor: null,
      });

      await controller.findAll({ sort });

      expect(vehicleModelsService.findPaginated).toHaveBeenCalledWith(
        expect.objectContaining({ sort: expected }),
      );
    });
  });

  describe('findMatchIds', () => {
    it('matches by name and returns the service ids', async () => {
      vehicleModelsService.findIdsByMatch.mockResolvedValue(['vm-1', 'vm-2']);

      const ids = await controller.findMatchIds({
        by: 'name',
        name: 'Polo 6N1',
      });

      expect(vehicleModelsService.findIdsByMatch).toHaveBeenCalledWith({
        by: 'name',
        name: 'Polo 6N1',
      });
      expect(ids).toEqual(['vm-1', 'vm-2']);
    });

    it('matches by brand and model', async () => {
      vehicleModelsService.findIdsByMatch.mockResolvedValue([]);

      await controller.findMatchIds({
        by: 'model',
        brand: 'Volkswagen',
        model: 'Polo',
      });

      expect(vehicleModelsService.findIdsByMatch).toHaveBeenCalledWith({
        by: 'model',
        brand: 'Volkswagen',
        model: 'Polo',
      });
    });
  });

  describe('bulkUpdateImage', () => {
    it('applies the image and returns the number of updated models', async () => {
      vehicleModelsService.bulkSetImage.mockResolvedValue(2);
      const dto = {
        ids: [
          'b3a5c1d2-4e6f-4a8b-9c0d-1e2f3a4b5c6d',
          'c3a5c1d2-4e6f-4a8b-9c0d-1e2f3a4b5c6d',
        ],
        imageUrl: 'https://cdn.example.com/vehicle-images/polo.jpg',
      };

      const result = await controller.bulkUpdateImage(dto);

      expect(vehicleModelsService.bulkSetImage).toHaveBeenCalledWith(
        dto.ids,
        dto.imageUrl,
      );
      expect(result).toEqual({ updated: 2 });
    });
  });

  describe('findOne', () => {
    it('returns the vehicle model with all known issues when no locale is given', async () => {
      vehicleModelsService.findById.mockResolvedValue(vehicleModel);
      const knownIssues = [{ id: 'ki-1' }] as KnownIssue[];
      knownIssuesService.findByVehicleModelId.mockResolvedValue(knownIssues);

      const result = await controller.findOne('vm-1', {});

      expect(knownIssuesService.findByVehicleModelId).toHaveBeenCalledWith(
        'vm-1',
      );
      expect(result.vehicle.id).toBe('vm-1');
      expect(result.knownIssues).toHaveLength(1);
    });

    it('filters known issues by locale when given', async () => {
      vehicleModelsService.findById.mockResolvedValue(vehicleModel);
      knownIssuesService.findByVehicleModelIdAndLocale.mockResolvedValue([]);

      await controller.findOne('vm-1', { locale: LookupLocale.PtPt });

      expect(
        knownIssuesService.findByVehicleModelIdAndLocale,
      ).toHaveBeenCalledWith('vm-1', LookupLocale.PtPt);
    });

    it('throws NotFoundException when the vehicle model does not exist', async () => {
      vehicleModelsService.findById.mockResolvedValue(null);

      await expect(controller.findOne('missing', {})).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('create', () => {
    it('creates the vehicle model', async () => {
      vehicleModelsService.create.mockResolvedValue(vehicleModel);

      const result = await controller.create({
        brand: 'Volkswagen',
        model: 'Polo',
        yearFrom: 2001,
        engine: '1.0',
      });

      expect(vehicleModelsService.create).toHaveBeenCalled();
      expect(result.id).toBe('vm-1');
    });
  });

  describe('update', () => {
    it('updates the vehicle model', async () => {
      const updated = { ...vehicleModel, brand: 'Škoda' };
      vehicleModelsService.update.mockResolvedValue(updated);

      const result = await controller.update('vm-1', { brand: 'Škoda' });

      expect(vehicleModelsService.update).toHaveBeenCalledWith('vm-1', {
        brand: 'Škoda',
      });
      expect(result.brand).toBe('Škoda');
    });
  });

  describe('remove', () => {
    it('soft deletes the vehicle model', async () => {
      vehicleModelsService.softDelete.mockResolvedValue(undefined);

      await controller.remove('vm-1');

      expect(vehicleModelsService.softDelete).toHaveBeenCalledWith('vm-1');
    });
  });
});
