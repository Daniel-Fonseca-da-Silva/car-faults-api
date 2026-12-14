import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { LookupLocale } from '../common/enums/lookup-locale.enum';
import { KnownIssue } from '../known-issues/entities/known-issue.entity';
import { KnownIssuesService } from '../known-issues/known-issues.service';
import { VehicleModel } from '../vehicle-models/entities/vehicle-model.entity';
import { VehicleModelsService } from '../vehicle-models/vehicle-models.service';
import { UserVehicle } from './entities/user-vehicle.entity';
import { UserVehiclesRepository } from './user-vehicles.repository';
import { UserVehiclesService } from './user-vehicles.service';

describe('UserVehiclesService', () => {
  let userVehiclesService: UserVehiclesService;
  let userVehiclesRepository: {
    findPageByUserId: jest.Mock;
    existsByVehicleModelAndYear: jest.Mock;
    findById: jest.Mock;
    findByUniqueKey: jest.Mock;
    findDeletedByUniqueKey: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    restore: jest.Mock;
    softDelete: jest.Mock;
    countByUserId: jest.Mock;
  };
  let vehicleModelsService: { findById: jest.Mock; findByLookup: jest.Mock };
  let knownIssuesService: {
    findByVehicleModelId: jest.Mock;
    findByVehicleModelIdAndLocale: jest.Mock;
    countByVehicleModelId: jest.Mock;
    countByVehicleModelIdAndLocale: jest.Mock;
  };
  let cache: { del: jest.Mock };

  const userId = 'user-1';

  const buildUserVehicle = (overrides: Partial<UserVehicle> = {}) =>
    ({
      id: 'uv-1',
      userId,
      vehicleModelId: null,
      brand: 'Volkswagen',
      model: 'Polo',
      year: 2001,
      engine: '1.0',
      name: '6N1',
      doors: null,
      createdAt: new Date('2026-01-01'),
      ...overrides,
    }) as UserVehicle;

  beforeEach(async () => {
    userVehiclesRepository = {
      findPageByUserId: jest.fn(),
      existsByVehicleModelAndYear: jest.fn(),
      findById: jest.fn(),
      findByUniqueKey: jest.fn(),
      findDeletedByUniqueKey: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      restore: jest.fn(),
      softDelete: jest.fn(),
      countByUserId: jest.fn(),
    };
    vehicleModelsService = {
      findById: jest.fn(),
      findByLookup: jest.fn(),
    };
    knownIssuesService = {
      findByVehicleModelId: jest.fn(),
      findByVehicleModelIdAndLocale: jest.fn(),
      countByVehicleModelId: jest.fn(),
      countByVehicleModelIdAndLocale: jest.fn(),
    };
    cache = { del: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserVehiclesService,
        {
          provide: UserVehiclesRepository,
          useValue: userVehiclesRepository,
        },
        { provide: VehicleModelsService, useValue: vehicleModelsService },
        { provide: KnownIssuesService, useValue: knownIssuesService },
        { provide: CACHE_MANAGER, useValue: cache },
      ],
    }).compile();

    userVehiclesService = module.get(UserVehiclesService);
  });

  it('should be defined', () => {
    expect(userVehiclesService).toBeDefined();
  });

  describe('findAllByUserWithIssueCounts', () => {
    it('pairs each vehicle with its known issues count from the catalog, defaulting to en-GB and no cursor', async () => {
      const linked = buildUserVehicle({ id: 'uv-1', vehicleModelId: 'vm-1' });
      const unlinked = buildUserVehicle({ id: 'uv-2', vehicleModelId: null });
      userVehiclesRepository.findPageByUserId.mockResolvedValue([
        linked,
        unlinked,
      ]);
      knownIssuesService.countByVehicleModelIdAndLocale.mockResolvedValue(3);

      const result = await userVehiclesService.findAllByUserWithIssueCounts(
        userId,
        {},
      );

      expect(userVehiclesRepository.findPageByUserId).toHaveBeenCalledWith(
        userId,
        20,
        undefined,
      );
      expect(
        knownIssuesService.countByVehicleModelIdAndLocale,
      ).toHaveBeenCalledWith('vm-1', LookupLocale.EnGb);
      expect(
        knownIssuesService.countByVehicleModelIdAndLocale,
      ).toHaveBeenCalledTimes(1);
      expect(result.items).toEqual([
        { userVehicle: linked, knownIssuesCount: 3 },
        { userVehicle: unlinked, knownIssuesCount: 0 },
      ]);
      expect(result.nextCursor).toBeNull();
    });

    it('propagates the given locale', async () => {
      const linked = buildUserVehicle({ id: 'uv-1', vehicleModelId: 'vm-1' });
      userVehiclesRepository.findPageByUserId.mockResolvedValue([linked]);
      knownIssuesService.countByVehicleModelIdAndLocale.mockResolvedValue(2);

      await userVehiclesService.findAllByUserWithIssueCounts(userId, {
        language: LookupLocale.PtPt,
      });

      expect(
        knownIssuesService.countByVehicleModelIdAndLocale,
      ).toHaveBeenCalledWith('vm-1', LookupLocale.PtPt);
    });

    it('returns an encoded nextCursor when the repository reports a lookahead row', async () => {
      const first = buildUserVehicle({
        id: 'uv-2',
        createdAt: new Date('2026-01-02'),
      });
      const second = buildUserVehicle({
        id: 'uv-1',
        createdAt: new Date('2026-01-01'),
      });
      userVehiclesRepository.findPageByUserId.mockResolvedValue([
        first,
        second,
      ]);

      const result = await userVehiclesService.findAllByUserWithIssueCounts(
        userId,
        { limit: 1 },
      );

      expect(userVehiclesRepository.findPageByUserId).toHaveBeenCalledWith(
        userId,
        1,
        undefined,
      );
      expect(result.items).toHaveLength(1);
      expect(result.nextCursor).not.toBeNull();
    });

    it('decodes the given cursor and passes it to the repository', async () => {
      userVehiclesRepository.findPageByUserId.mockResolvedValue([]);
      const cursor = Buffer.from(
        JSON.stringify({
          createdAt: '2026-01-01T00:00:00.000Z',
          id: 'uv-0',
        }),
        'utf8',
      ).toString('base64url');

      await userVehiclesService.findAllByUserWithIssueCounts(userId, {
        cursor,
      });

      expect(userVehiclesRepository.findPageByUserId).toHaveBeenCalledWith(
        userId,
        20,
        { createdAt: '2026-01-01T00:00:00.000Z', id: 'uv-0' },
      );
    });

    it('clamps limit to the maximum', async () => {
      userVehiclesRepository.findPageByUserId.mockResolvedValue([]);

      await userVehiclesService.findAllByUserWithIssueCounts(userId, {
        limit: 500,
      });

      expect(userVehiclesRepository.findPageByUserId).toHaveBeenCalledWith(
        userId,
        100,
        undefined,
      );
    });
  });

  describe('status', () => {
    it('delegates to the repository', async () => {
      userVehiclesRepository.existsByVehicleModelAndYear.mockResolvedValue(
        true,
      );

      const result = await userVehiclesService.status(userId, 'vm-1', 2001);

      expect(
        userVehiclesRepository.existsByVehicleModelAndYear,
      ).toHaveBeenCalledWith(userId, 'vm-1', 2001);
      expect(result).toBe(true);
    });
  });

  describe('countKnownIssues', () => {
    it('returns 0 without querying the catalog when the vehicle has no vehicleModelId', async () => {
      const result = await userVehiclesService.countKnownIssues(
        buildUserVehicle({ vehicleModelId: null }),
      );

      expect(result).toBe(0);
      expect(
        knownIssuesService.countByVehicleModelIdAndLocale,
      ).not.toHaveBeenCalled();
    });

    it('delegates to KnownIssuesService with en-GB by default', async () => {
      knownIssuesService.countByVehicleModelIdAndLocale.mockResolvedValue(3);

      const result = await userVehiclesService.countKnownIssues(
        buildUserVehicle({ vehicleModelId: 'vm-1' }),
      );

      expect(
        knownIssuesService.countByVehicleModelIdAndLocale,
      ).toHaveBeenCalledWith('vm-1', LookupLocale.EnGb);
      expect(result).toBe(3);
    });

    it('delegates to KnownIssuesService with the given locale', async () => {
      knownIssuesService.countByVehicleModelIdAndLocale.mockResolvedValue(1);

      const result = await userVehiclesService.countKnownIssues(
        buildUserVehicle({ vehicleModelId: 'vm-1' }),
        LookupLocale.PtPt,
      );

      expect(
        knownIssuesService.countByVehicleModelIdAndLocale,
      ).toHaveBeenCalledWith('vm-1', LookupLocale.PtPt);
      expect(result).toBe(1);
    });
  });

  describe('findOneByUser', () => {
    it('returns the vehicle when owned by the user', async () => {
      const userVehicle = buildUserVehicle();
      userVehiclesRepository.findById.mockResolvedValue(userVehicle);

      const result = await userVehiclesService.findOneByUser('uv-1', userId);

      expect(result).toBe(userVehicle);
    });

    it('throws NotFoundException when the vehicle does not exist', async () => {
      userVehiclesRepository.findById.mockResolvedValue(null);

      await expect(
        userVehiclesService.findOneByUser('uv-1', userId),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws NotFoundException when the vehicle belongs to another user', async () => {
      userVehiclesRepository.findById.mockResolvedValue(
        buildUserVehicle({ userId: 'other-user' }),
      );

      await expect(
        userVehiclesService.findOneByUser('uv-1', userId),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('countByUser', () => {
    it('delegates to the repository', async () => {
      userVehiclesRepository.countByUserId.mockResolvedValue(2);

      const result = await userVehiclesService.countByUser(userId);

      expect(userVehiclesRepository.countByUserId).toHaveBeenCalledWith(userId);
      expect(result).toBe(2);
    });
  });

  describe('findKnownIssues', () => {
    it('returns an empty array when the vehicle is not linked to the catalog', async () => {
      const result = await userVehiclesService.findKnownIssues(
        buildUserVehicle({ vehicleModelId: null }),
      );

      expect(result).toEqual([]);
      expect(
        knownIssuesService.findByVehicleModelIdAndLocale,
      ).not.toHaveBeenCalled();
    });

    it('delegates to KnownIssuesService with en-GB by default', async () => {
      const knownIssues = [{ id: 'ki-1' }] as KnownIssue[];
      knownIssuesService.findByVehicleModelIdAndLocale.mockResolvedValue(
        knownIssues,
      );

      const result = await userVehiclesService.findKnownIssues(
        buildUserVehicle({ vehicleModelId: 'vm-1' }),
      );

      expect(
        knownIssuesService.findByVehicleModelIdAndLocale,
      ).toHaveBeenCalledWith('vm-1', LookupLocale.EnGb);
      expect(result).toBe(knownIssues);
    });

    it('delegates to KnownIssuesService with the given locale', async () => {
      const knownIssues = [{ id: 'ki-2' }] as KnownIssue[];
      knownIssuesService.findByVehicleModelIdAndLocale.mockResolvedValue(
        knownIssues,
      );

      const result = await userVehiclesService.findKnownIssues(
        buildUserVehicle({ vehicleModelId: 'vm-1' }),
        LookupLocale.PtPt,
      );

      expect(
        knownIssuesService.findByVehicleModelIdAndLocale,
      ).toHaveBeenCalledWith('vm-1', LookupLocale.PtPt);
      expect(result).toBe(knownIssues);
    });
  });

  describe('create', () => {
    it('creates a vehicle from brand/model/year/engine and links a catalog HIT', async () => {
      const vehicleModel = { id: 'vm-1', doors: 5 } as VehicleModel;
      vehicleModelsService.findByLookup.mockResolvedValue(vehicleModel);
      userVehiclesRepository.findByUniqueKey.mockResolvedValue(null);
      userVehiclesRepository.findDeletedByUniqueKey.mockResolvedValue(null);
      const created = buildUserVehicle();
      userVehiclesRepository.create.mockReturnValue(created);
      userVehiclesRepository.save.mockResolvedValue(created);

      const result = await userVehiclesService.create(userId, {
        brand: 'Volkswagen',
        model: 'Polo',
        year: 2001,
        engine: '1.0',
      });

      expect(vehicleModelsService.findByLookup).toHaveBeenCalledWith({
        brand: 'Volkswagen',
        model: 'Polo',
        year: 2001,
        engine: '1.0',
      });
      expect(userVehiclesRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId,
          vehicleModelId: 'vm-1',
          brand: 'Volkswagen',
          model: 'Polo',
          year: 2001,
          engine: '1.0',
          doors: null,
          name: null,
        }),
      );
      expect(cache.del).toHaveBeenCalledWith('user:stats:user-1');
      expect(result).toBe(created);
    });

    it('leaves vehicleModelId null on a catalog MISS and keeps the given doors', async () => {
      vehicleModelsService.findByLookup.mockResolvedValue(null);
      userVehiclesRepository.findByUniqueKey.mockResolvedValue(null);
      userVehiclesRepository.findDeletedByUniqueKey.mockResolvedValue(null);
      const created = buildUserVehicle();
      userVehiclesRepository.create.mockReturnValue(created);
      userVehiclesRepository.save.mockResolvedValue(created);

      await userVehiclesService.create(userId, {
        brand: 'Volkswagen',
        model: 'Polo',
        year: 2001,
        engine: '1.0',
        doors: 3,
        name: '6N1',
      });

      expect(userVehiclesRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          vehicleModelId: null,
          doors: 3,
          name: '6N1',
        }),
      );
    });

    it('derives brand/model/engine/doors from the catalog when vehicleModelId is given', async () => {
      const vehicleModel = {
        id: 'vm-1',
        brand: 'Volkswagen',
        model: 'Polo',
        engine: '1.0',
        doors: 5,
      } as VehicleModel;
      vehicleModelsService.findById.mockResolvedValue(vehicleModel);
      userVehiclesRepository.findByUniqueKey.mockResolvedValue(null);
      userVehiclesRepository.findDeletedByUniqueKey.mockResolvedValue(null);
      const created = buildUserVehicle();
      userVehiclesRepository.create.mockReturnValue(created);
      userVehiclesRepository.save.mockResolvedValue(created);

      await userVehiclesService.create(userId, {
        vehicleModelId: 'vm-1',
        year: 2001,
        doors: 3,
      });

      expect(vehicleModelsService.findById).toHaveBeenCalledWith('vm-1');
      expect(vehicleModelsService.findByLookup).not.toHaveBeenCalled();
      expect(userVehiclesRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          vehicleModelId: 'vm-1',
          brand: 'Volkswagen',
          model: 'Polo',
          engine: '1.0',
          doors: 5,
        }),
      );
    });

    it('throws NotFoundException when vehicleModelId does not exist in the catalog', async () => {
      vehicleModelsService.findById.mockResolvedValue(null);

      await expect(
        userVehiclesService.create(userId, {
          vehicleModelId: 'missing',
          year: 2001,
        }),
      ).rejects.toThrow(NotFoundException);
      expect(userVehiclesRepository.create).not.toHaveBeenCalled();
    });

    it('throws ConflictException when the vehicle is already in the garage', async () => {
      vehicleModelsService.findByLookup.mockResolvedValue(null);
      userVehiclesRepository.findByUniqueKey.mockResolvedValue(
        buildUserVehicle(),
      );

      await expect(
        userVehiclesService.create(userId, {
          brand: 'Volkswagen',
          model: 'Polo',
          year: 2001,
          engine: '1.0',
        }),
      ).rejects.toThrow(ConflictException);
      expect(userVehiclesRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('throws NotFoundException when the vehicle does not exist', async () => {
      userVehiclesRepository.findById.mockResolvedValue(null);

      await expect(
        userVehiclesService.update('uv-1', userId, { name: 'New name' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws NotFoundException when the vehicle belongs to another user', async () => {
      userVehiclesRepository.findById.mockResolvedValue(
        buildUserVehicle({ userId: 'other-user' }),
      );

      await expect(
        userVehiclesService.update('uv-1', userId, { name: 'New name' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('updates name and doors without touching the catalog link', async () => {
      const userVehicle = buildUserVehicle({ doors: 3 });
      userVehiclesRepository.findById.mockResolvedValue(userVehicle);
      userVehiclesRepository.save.mockImplementation((uv) =>
        Promise.resolve(uv),
      );

      const result = await userVehiclesService.update('uv-1', userId, {
        name: 'New name',
        doors: 5,
      });

      expect(vehicleModelsService.findByLookup).not.toHaveBeenCalled();
      expect(vehicleModelsService.findById).not.toHaveBeenCalled();
      expect(userVehiclesRepository.findByUniqueKey).not.toHaveBeenCalled();
      expect(result.name).toBe('New name');
      expect(result.doors).toBe(5);
    });

    it('re-resolves the catalog link when brand/model/year/engine change', async () => {
      const userVehicle = buildUserVehicle({ vehicleModelId: null });
      userVehiclesRepository.findById.mockResolvedValue(userVehicle);
      userVehiclesRepository.findByUniqueKey.mockResolvedValue(null);
      const matched = { id: 'vm-2' } as VehicleModel;
      vehicleModelsService.findByLookup.mockResolvedValue(matched);
      userVehiclesRepository.save.mockImplementation((uv) =>
        Promise.resolve(uv),
      );

      const result = await userVehiclesService.update('uv-1', userId, {
        year: 2005,
      });

      expect(vehicleModelsService.findByLookup).toHaveBeenCalledWith({
        brand: 'Volkswagen',
        model: 'Polo',
        name: '6N1',
        year: 2005,
        engine: '1.0',
      });
      expect(userVehiclesRepository.findByUniqueKey).toHaveBeenCalledWith(
        {
          userId,
          brand: 'Volkswagen',
          model: 'Polo',
          year: 2005,
          engine: '1.0',
        },
        'uv-1',
      );
      expect(result.vehicleModelId).toBe('vm-2');
      expect(result.year).toBe(2005);
    });

    it('derives fields from the catalog when vehicleModelId is set directly', async () => {
      const userVehicle = buildUserVehicle();
      userVehiclesRepository.findById.mockResolvedValue(userVehicle);
      userVehiclesRepository.findByUniqueKey.mockResolvedValue(null);
      const vehicleModel = {
        id: 'vm-3',
        brand: 'Peugeot',
        model: '206',
        engine: '1.4',
        doors: 5,
      } as VehicleModel;
      vehicleModelsService.findById.mockResolvedValue(vehicleModel);
      userVehiclesRepository.save.mockImplementation((uv) =>
        Promise.resolve(uv),
      );

      const result = await userVehiclesService.update('uv-1', userId, {
        vehicleModelId: 'vm-3',
      });

      expect(vehicleModelsService.findById).toHaveBeenCalledWith('vm-3');
      expect(result).toMatchObject({
        vehicleModelId: 'vm-3',
        brand: 'Peugeot',
        model: '206',
        engine: '1.4',
        doors: 5,
        year: 2001,
      });
    });

    it('overrides the year when both vehicleModelId and year are given', async () => {
      const userVehicle = buildUserVehicle();
      userVehiclesRepository.findById.mockResolvedValue(userVehicle);
      userVehiclesRepository.findByUniqueKey.mockResolvedValue(null);
      const vehicleModel = {
        id: 'vm-3',
        brand: 'Peugeot',
        model: '206',
        engine: '1.4',
        doors: 5,
      } as VehicleModel;
      vehicleModelsService.findById.mockResolvedValue(vehicleModel);
      userVehiclesRepository.save.mockImplementation((uv) =>
        Promise.resolve(uv),
      );

      const result = await userVehiclesService.update('uv-1', userId, {
        vehicleModelId: 'vm-3',
        year: 1999,
      });

      expect(result).toMatchObject({
        vehicleModelId: 'vm-3',
        year: 1999,
      });
    });

    it('overrides brand/model/engine via a re-resolved lookup while keeping the existing year', async () => {
      const userVehicle = buildUserVehicle();
      userVehiclesRepository.findById.mockResolvedValue(userVehicle);
      userVehiclesRepository.findByUniqueKey.mockResolvedValue(null);
      const matched = { id: 'vm-4' } as VehicleModel;
      vehicleModelsService.findByLookup.mockResolvedValue(matched);
      userVehiclesRepository.save.mockImplementation((uv) =>
        Promise.resolve(uv),
      );

      const result = await userVehiclesService.update('uv-1', userId, {
        brand: 'Peugeot',
        model: '206',
        engine: '1.4',
      });

      expect(vehicleModelsService.findByLookup).toHaveBeenCalledWith({
        brand: 'Peugeot',
        model: '206',
        name: '6N1',
        year: 2001,
        engine: '1.4',
      });
      expect(result).toMatchObject({
        vehicleModelId: 'vm-4',
        brand: 'Peugeot',
        model: '206',
        engine: '1.4',
        year: 2001,
      });
    });

    it('throws NotFoundException when the given vehicleModelId does not exist', async () => {
      userVehiclesRepository.findById.mockResolvedValue(buildUserVehicle());
      vehicleModelsService.findById.mockResolvedValue(null);

      await expect(
        userVehiclesService.update('uv-1', userId, {
          vehicleModelId: 'missing',
        }),
      ).rejects.toThrow(NotFoundException);
      expect(userVehiclesRepository.save).not.toHaveBeenCalled();
    });

    it('throws ConflictException when the resolved combination already exists for another vehicle', async () => {
      userVehiclesRepository.findById.mockResolvedValue(buildUserVehicle());
      vehicleModelsService.findByLookup.mockResolvedValue(null);
      userVehiclesRepository.findByUniqueKey.mockResolvedValue(
        buildUserVehicle({ id: 'uv-2' }),
      );

      await expect(
        userVehiclesService.update('uv-1', userId, { year: 2005 }),
      ).rejects.toThrow(ConflictException);
      expect(userVehiclesRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('deletes the vehicle when owned by the user', async () => {
      userVehiclesRepository.findById.mockResolvedValue(buildUserVehicle());

      await userVehiclesService.remove('uv-1', userId);

      expect(userVehiclesRepository.softDelete).toHaveBeenCalledWith('uv-1');
      expect(cache.del).toHaveBeenCalledWith('user:stats:user-1');
    });

    it('throws NotFoundException when the vehicle does not exist', async () => {
      userVehiclesRepository.findById.mockResolvedValue(null);

      await expect(userVehiclesService.remove('uv-1', userId)).rejects.toThrow(
        NotFoundException,
      );
      expect(userVehiclesRepository.softDelete).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when the vehicle belongs to another user', async () => {
      userVehiclesRepository.findById.mockResolvedValue(
        buildUserVehicle({ userId: 'other-user' }),
      );

      await expect(userVehiclesService.remove('uv-1', userId)).rejects.toThrow(
        NotFoundException,
      );
      expect(userVehiclesRepository.softDelete).not.toHaveBeenCalled();
    });

    it('does not fail the request when stats cache eviction errors', async () => {
      userVehiclesRepository.findById.mockResolvedValue(buildUserVehicle());
      cache.del.mockRejectedValue(new Error('redis down'));

      await expect(
        userVehiclesService.remove('uv-1', userId),
      ).resolves.toBeUndefined();
    });
  });
});
