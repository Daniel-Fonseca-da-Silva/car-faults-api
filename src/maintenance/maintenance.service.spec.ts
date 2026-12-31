import { LookupLocale } from '../common/enums/lookup-locale.enum';
import { BadRequestException } from '@nestjs/common';
import { MaintenanceService } from './maintenance.service';
import { MaintenanceRepository } from './maintenance.repository';
import { UserVehiclesService } from '../user-vehicles/user-vehicles.service';
import { CreateMaintenanceRecordDto } from './dto/create-maintenance-record.dto';
import { explanationFingerprint } from './maintenance-fingerprint';

describe('MaintenanceService', () => {
  const vehicle = {
    id: 'uv-1',
    brand: 'Volkswagen',
    model: 'Polo',
    year: 2001,
    engine: '1.0',
    currentKm: 120000,
    kmUpdatedAt: '2026-12-01',
    purchaseDate: null,
  };

  let userVehicles: { findOneByUser: jest.Mock; updateMileage: jest.Mock };
  let repository: {
    findLatestByVehicle: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    findExplanations: jest.Mock;
    findExplanationsInOtherLanguages: jest.Mock;
    saveExplanations: jest.Mock;
    deleteExplanationsExcept: jest.Mock;
  };
  let explainer: { explain: jest.Mock };
  let translator: { translate: jest.Mock };
  let service: MaintenanceService;

  beforeEach(() => {
    userVehicles = {
      findOneByUser: jest.fn().mockResolvedValue(vehicle),
      updateMileage: jest.fn(),
    };
    repository = {
      findLatestByVehicle: jest.fn().mockResolvedValue([]),
      create: jest.fn((data: Record<string, unknown>) => ({
        id: 'rec-1',
        ...data,
      })),
      save: jest.fn((record) => Promise.resolve(record)),
      findExplanations: jest.fn().mockResolvedValue([]),
      findExplanationsInOtherLanguages: jest.fn().mockResolvedValue([]),
      saveExplanations: jest.fn().mockResolvedValue(undefined),
      deleteExplanationsExcept: jest.fn().mockResolvedValue(undefined),
    };
    explainer = { explain: jest.fn().mockResolvedValue([]) };
    translator = { translate: jest.fn().mockResolvedValue([]) };
    service = new MaintenanceService(
      userVehicles as unknown as UserVehiclesService,
      repository as unknown as MaintenanceRepository,
      explainer,
      translator,
    );
  });

  it('returns one item per workshop component, with the latest saved record', async () => {
    const status = await service.getStatus('uv-1', 'user-1');

    expect(status.items).toHaveLength(13);
    expect(status.mileage).toEqual({
      currentKm: 120000,
      readingDate: '2026-12-01',
      purchaseDate: null,
    });
  });

  it('checks ownership through the user-vehicles service before reading', async () => {
    await service.getStatus('uv-1', 'user-1');

    expect(userVehicles.findOneByUser).toHaveBeenCalledWith('uv-1', 'user-1');
  });

  it('updates the mileage of an owned vehicle', async () => {
    await service.updateMileage('uv-1', 'user-1', {
      currentKm: 130000,
      readingDate: '2026-12-20',
      purchaseDate: '2020-03-15',
    });

    expect(userVehicles.updateMileage).toHaveBeenCalledWith(
      'uv-1',
      'user-1',
      130000,
      '2026-12-20',
      '2020-03-15',
    );
  });

  it('stores a record for the vehicle as the owner', async () => {
    const dto: CreateMaintenanceRecordDto = {
      component: 'engine-oil',
      status: 'saved',
      performedAt: '2026-06-01',
      kmAtService: 119000,
    };

    await service.createRecord('uv-1', 'user-1', dto);

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userVehicleId: 'uv-1',
        component: 'engine-oil',
        status: 'saved',
        performedAt: '2026-06-01',
        kmAtService: 119000,
        tireWidth: null,
        notes: null,
        source: 'user',
      }),
    );
  });

  it('rejects tire fields on a non-tire component', async () => {
    await expect(
      service.createRecord('uv-1', 'user-1', {
        component: 'front-brakes',
        status: 'saved',
        tireWidth: 175,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('accepts tire fields on a tire component', async () => {
    await service.createRecord('uv-1', 'user-1', {
      component: 'front-tire',
      status: 'saved',
      tireWidth: 175,
      tireAspect: 70,
      tireRim: 14,
      tireType: 'summer',
    });

    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({ tireWidth: 175, tireType: 'summer' }),
    );
  });

  it('does not call the AI when the owner has saved no service', async () => {
    const explanations = await service.explain(
      'uv-1',
      'user-1',
      LookupLocale.PtBr,
    );

    expect(explanations).toEqual([]);
    expect(explainer.explain).not.toHaveBeenCalled();
  });

  describe('explanations', () => {
    const savedRecord = {
      component: 'engine-oil',
      status: 'saved',
      performedAt: '2026-06-01',
      kmAtService: 119000,
      createdAt: new Date('2026-06-01'),
    };
    const inputs = {
      vehicle: {
        brand: 'Volkswagen',
        model: 'Polo',
        year: 2001,
        engine: '1.0',
      },
      currentKm: 120000,
      readingDate: '2026-12-01',
      purchaseDate: null,
    };
    const oilItem = {
      component: 'engine-oil' as const,
      serviceDate: '2026-06-01',
      serviceKm: 119000,
    };

    beforeEach(() => {
      repository.findLatestByVehicle.mockResolvedValue([savedRecord]);
    });

    it('reuses the saved explanation when its data has not changed', async () => {
      repository.findExplanations.mockResolvedValue([
        {
          component: 'engine-oil',
          text: 'Troque o óleo.',
          condition: 'attention',
          wearPercent: 80,
          inputHash: explanationFingerprint(inputs, oilItem),
        },
      ]);

      const explanations = await service.explain(
        'uv-1',
        'user-1',
        LookupLocale.PtBr,
      );

      expect(explanations).toEqual([
        {
          component: 'engine-oil',
          text: 'Troque o óleo.',
          condition: 'attention',
          wearPercent: 80,
        },
      ]);
      expect(explainer.explain).not.toHaveBeenCalled();
      expect(repository.saveExplanations).not.toHaveBeenCalled();
    });

    it('asks the AI again and saves the result when the data changed', async () => {
      repository.findExplanations.mockResolvedValue([
        {
          component: 'engine-oil',
          text: 'Antigo.',
          condition: 'good',
          wearPercent: 10,
          inputHash: 'hash-antigo',
        },
      ]);
      explainer.explain.mockResolvedValue([
        {
          component: 'engine-oil',
          text: 'Novo texto.',
          condition: 'critical',
          wearPercent: 100,
        },
      ]);

      const explanations = await service.explain(
        'uv-1',
        'user-1',
        LookupLocale.PtBr,
      );

      expect(explainer.explain).toHaveBeenCalledWith(
        expect.objectContaining({
          language: LookupLocale.PtBr,
          items: [oilItem],
        }),
      );
      expect(repository.saveExplanations).toHaveBeenCalledWith([
        expect.objectContaining({
          userVehicleId: 'uv-1',
          component: 'engine-oil',
          language: LookupLocale.PtBr,
          text: 'Novo texto.',
          condition: 'critical',
          wearPercent: 100,
          inputHash: explanationFingerprint(inputs, oilItem),
        }),
      ]);
      expect(explanations).toEqual([
        {
          component: 'engine-oil',
          text: 'Novo texto.',
          condition: 'critical',
          wearPercent: 100,
        },
      ]);
    });

    it('translates an explanation saved for the same data in another language', async () => {
      repository.findExplanationsInOtherLanguages.mockResolvedValue([
        {
          component: 'engine-oil',
          language: 'pt-PT',
          text: 'Troque o óleo em breve.',
          condition: 'attention',
          wearPercent: 80,
          inputHash: explanationFingerprint(inputs, oilItem),
        },
      ]);
      translator.translate.mockResolvedValue([
        { component: 'engine-oil', text: 'Troque o óleo logo.' },
      ]);

      const explanations = await service.explain(
        'uv-1',
        'user-1',
        LookupLocale.PtBr,
      );

      expect(translator.translate).toHaveBeenCalledWith({
        sourceLanguage: 'pt-PT',
        targetLanguage: LookupLocale.PtBr,
        items: [{ component: 'engine-oil', text: 'Troque o óleo em breve.' }],
      });
      expect(explainer.explain).not.toHaveBeenCalled();
      expect(repository.saveExplanations).toHaveBeenCalledWith([
        expect.objectContaining({
          userVehicleId: 'uv-1',
          component: 'engine-oil',
          language: LookupLocale.PtBr,
          text: 'Troque o óleo logo.',
          condition: 'attention',
          wearPercent: 80,
          inputHash: explanationFingerprint(inputs, oilItem),
        }),
      ]);
      expect(explanations).toEqual([
        {
          component: 'engine-oil',
          text: 'Troque o óleo logo.',
          condition: 'attention',
          wearPercent: 80,
        },
      ]);
    });

    it('does not translate an explanation whose data has changed', async () => {
      repository.findExplanationsInOtherLanguages.mockResolvedValue([
        {
          component: 'engine-oil',
          language: 'pt-PT',
          text: 'Antigo.',
          condition: 'good',
          wearPercent: 10,
          inputHash: 'hash-antigo',
        },
      ]);
      explainer.explain.mockResolvedValue([
        {
          component: 'engine-oil',
          text: 'Novo.',
          condition: 'critical',
          wearPercent: 100,
        },
      ]);

      await service.explain('uv-1', 'user-1', LookupLocale.PtBr);

      expect(translator.translate).not.toHaveBeenCalled();
      expect(explainer.explain).toHaveBeenCalledWith(
        expect.objectContaining({ items: [oilItem] }),
      );
    });

    it('asks the AI to write the explanation when the translation fails', async () => {
      repository.findExplanationsInOtherLanguages.mockResolvedValue([
        {
          component: 'engine-oil',
          language: 'pt-PT',
          text: 'Troque o óleo em breve.',
          condition: 'attention',
          wearPercent: 80,
          inputHash: explanationFingerprint(inputs, oilItem),
        },
      ]);
      translator.translate.mockRejectedValue(new Error('AI down'));
      explainer.explain.mockResolvedValue([
        {
          component: 'engine-oil',
          text: 'Gerado.',
          condition: 'critical',
          wearPercent: 100,
        },
      ]);

      const explanations = await service.explain(
        'uv-1',
        'user-1',
        LookupLocale.PtBr,
      );

      expect(explainer.explain).toHaveBeenCalledWith(
        expect.objectContaining({ items: [oilItem] }),
      );
      expect(explanations).toEqual([
        {
          component: 'engine-oil',
          text: 'Gerado.',
          condition: 'critical',
          wearPercent: 100,
        },
      ]);
    });

    it('removes saved explanations of components that no longer have a service', async () => {
      repository.findLatestByVehicle.mockResolvedValue([]);

      await service.explain('uv-1', 'user-1', LookupLocale.PtBr);

      expect(repository.deleteExplanationsExcept).toHaveBeenCalledWith(
        'uv-1',
        LookupLocale.PtBr,
        [],
      );
      expect(explainer.explain).not.toHaveBeenCalled();
    });
  });
});
