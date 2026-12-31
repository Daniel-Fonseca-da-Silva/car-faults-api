import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { UserVehiclesService } from '../user-vehicles/user-vehicles.service';
import { CreateMaintenanceRecordDto } from './dto/create-maintenance-record.dto';
import { UpdateMileageDto } from './dto/update-mileage.dto';
import { LookupLocale } from '../common/enums/lookup-locale.enum';
import { MaintenanceRecord } from './entities/maintenance-record.entity';
import { SavedMaintenanceExplanation } from './entities/saved-maintenance-explanation.entity';
import {
  explanationFingerprint,
  type ExplanationInputs,
} from './maintenance-fingerprint';
import type { MaintenanceComponent } from './maintenance-component';
import { MaintenanceRepository } from './maintenance.repository';
import { MAINTENANCE_EXPLAINER } from './maintenance-explainer';
import type {
  MaintenanceExplainer,
  MaintenanceExplanation,
} from './maintenance-explainer';
import {
  MAINTENANCE_TRANSLATOR,
  type MaintenanceTranslator,
} from './maintenance-translator';
import {
  buildMaintenanceItems,
  isTireComponent,
  MaintenanceItemView,
  toExplainItems,
} from './maintenance-status';

export interface MaintenanceStatusResult {
  mileage: {
    currentKm: number | null;
    readingDate: string | null;
    purchaseDate: string | null;
  };
  items: MaintenanceItemView[];
}

@Injectable()
export class MaintenanceService {
  private readonly logger = new Logger(MaintenanceService.name);

  constructor(
    private readonly userVehiclesService: UserVehiclesService,
    private readonly maintenanceRepository: MaintenanceRepository,
    @Inject(MAINTENANCE_EXPLAINER)
    private readonly explainer: MaintenanceExplainer,
    @Inject(MAINTENANCE_TRANSLATOR)
    private readonly translator: MaintenanceTranslator,
  ) {}

  async getStatus(
    userVehicleId: string,
    userId: string,
  ): Promise<MaintenanceStatusResult> {
    const vehicle = await this.userVehiclesService.findOneByUser(
      userVehicleId,
      userId,
    );
    const records = await this.maintenanceRepository.findLatestByVehicle(
      vehicle.id,
    );
    return {
      mileage: {
        currentKm: vehicle.currentKm,
        readingDate: vehicle.kmUpdatedAt,
        purchaseDate: vehicle.purchaseDate,
      },
      items: buildMaintenanceItems(records),
    };
  }

  async updateMileage(
    userVehicleId: string,
    userId: string,
    dto: UpdateMileageDto,
  ): Promise<void> {
    await this.userVehiclesService.updateMileage(
      userVehicleId,
      userId,
      dto.currentKm,
      dto.readingDate,
      dto.purchaseDate,
    );
  }

  async createRecord(
    userVehicleId: string,
    userId: string,
    dto: CreateMaintenanceRecordDto,
  ): Promise<MaintenanceRecord> {
    const vehicle = await this.userVehiclesService.findOneByUser(
      userVehicleId,
      userId,
    );
    if (!isTireComponent(dto.component) && hasTireFields(dto)) {
      throw new BadRequestException(
        `Tire fields are only valid for tire components, not "${dto.component}"`,
      );
    }

    const record = this.maintenanceRepository.create({
      userVehicleId: vehicle.id,
      component: dto.component,
      status: dto.status,
      performedAt: dto.performedAt ?? null,
      kmAtService: dto.kmAtService ?? null,
      tireWidth: dto.tireWidth ?? null,
      tireAspect: dto.tireAspect ?? null,
      tireRim: dto.tireRim ?? null,
      tireType: dto.tireType ?? null,
      tireDot: dto.tireDot ?? null,
      notes: dto.notes ?? null,
      source: 'user',
    });
    return this.maintenanceRepository.save(record);
  }

  /**
   * One short explanation per component with a saved service. Explanations are
   * kept per vehicle and language. A saved one is reused while the data it was
   * made from (fingerprint) has not changed; only the others go to the AI.
   * Returns [] without calling the AI when no component has a saved service.
   */
  async explain(
    userVehicleId: string,
    userId: string,
    language: LookupLocale,
  ): Promise<MaintenanceExplanation[]> {
    const vehicle = await this.userVehiclesService.findOneByUser(
      userVehicleId,
      userId,
    );
    const records = await this.maintenanceRepository.findLatestByVehicle(
      vehicle.id,
    );
    const items = toExplainItems(buildMaintenanceItems(records));
    await this.maintenanceRepository.deleteExplanationsExcept(
      vehicle.id,
      language,
      items.map((item) => item.component),
    );
    if (items.length === 0) {
      return [];
    }

    const inputs: ExplanationInputs = {
      vehicle: {
        brand: vehicle.brand,
        model: vehicle.model,
        year: vehicle.year,
        engine: vehicle.engine,
      },
      currentKm: vehicle.currentKm,
      readingDate: vehicle.kmUpdatedAt,
      purchaseDate: vehicle.purchaseDate,
    };
    const pending = items.map((item) => ({
      item,
      hash: explanationFingerprint(inputs, item),
    }));

    const saved = await this.maintenanceRepository.findExplanations(
      vehicle.id,
      language,
    );
    const savedByComponent = new Map(saved.map((row) => [row.component, row]));
    const current = new Map<MaintenanceComponent, MaintenanceExplanation>();
    const stale: typeof pending = [];
    for (const entry of pending) {
      const row = savedByComponent.get(entry.item.component);
      if (row && row.inputHash === entry.hash) {
        current.set(entry.item.component, toExplanation(row));
      } else {
        stale.push(entry);
      }
    }

    if (stale.length > 0) {
      // Same data already explained in another language: translate it instead
      // of asking the AI to write it again.
      const translated = await this.translateFromOtherLanguages(
        vehicle.id,
        language,
        stale,
      );
      const rows: Partial<SavedMaintenanceExplanation>[] = [];
      for (const [component, { explanation, hash }] of translated) {
        current.set(component, explanation);
        rows.push(this.toRow(vehicle.id, language, explanation, hash));
      }

      const toGenerate = stale.filter(
        (entry) => !translated.has(entry.item.component),
      );
      if (toGenerate.length > 0) {
        const generated = await this.explainer.explain({
          language,
          ...inputs,
          items: toGenerate.map((entry) => entry.item),
        });
        const generatedByComponent = new Map(
          generated.map((entry) => [entry.component, entry]),
        );
        for (const { item, hash } of toGenerate) {
          const explanation = generatedByComponent.get(item.component);
          if (!explanation) continue;
          current.set(item.component, explanation);
          rows.push(this.toRow(vehicle.id, language, explanation, hash));
        }
      }
      await this.maintenanceRepository.saveExplanations(rows);
    }

    return pending.flatMap(({ item }) => {
      const explanation = current.get(item.component);
      return explanation ? [explanation] : [];
    });
  }

  /**
   * For stale components, looks for the same data (same fingerprint) saved in
   * another language and translates its text. Any component that cannot be
   * translated is left out, so the caller generates it instead.
   */
  private async translateFromOtherLanguages(
    userVehicleId: string,
    language: LookupLocale,
    stale: { item: { component: MaintenanceComponent }; hash: string }[],
  ): Promise<
    Map<
      MaintenanceComponent,
      { explanation: MaintenanceExplanation; hash: string }
    >
  > {
    const hashByComponent = new Map(
      stale.map((entry) => [entry.item.component, entry.hash]),
    );
    const others =
      await this.maintenanceRepository.findExplanationsInOtherLanguages(
        userVehicleId,
        language,
      );

    // One source row per component: the first whose fingerprint still matches.
    const donors = new Map<MaintenanceComponent, SavedMaintenanceExplanation>();
    for (const row of others) {
      if (donors.has(row.component)) continue;
      if (hashByComponent.get(row.component) === row.inputHash) {
        donors.set(row.component, row);
      }
    }

    const bySourceLanguage = new Map<string, SavedMaintenanceExplanation[]>();
    for (const row of donors.values()) {
      const group = bySourceLanguage.get(row.language) ?? [];
      group.push(row);
      bySourceLanguage.set(row.language, group);
    }

    const result = new Map<
      MaintenanceComponent,
      { explanation: MaintenanceExplanation; hash: string }
    >();
    for (const [sourceLanguage, rows] of bySourceLanguage) {
      try {
        const translations = await this.translator.translate({
          sourceLanguage,
          targetLanguage: language,
          items: rows.map((row) => ({
            component: row.component,
            text: row.text,
          })),
        });
        const textByComponent = new Map(
          translations.map((entry) => [entry.component, entry.text]),
        );
        for (const row of rows) {
          const text = textByComponent.get(row.component);
          if (text === undefined) continue;
          result.set(row.component, {
            explanation: {
              component: row.component,
              text,
              condition: row.condition,
              wearPercent: row.wearPercent,
            },
            hash: row.inputHash,
          });
        }
      } catch (error) {
        this.logger.warn(
          `Translating maintenance explanations from ${sourceLanguage} to ${language} failed; generating them instead: ${String(error)}`,
        );
      }
    }
    return result;
  }

  private toRow(
    userVehicleId: string,
    language: LookupLocale,
    explanation: MaintenanceExplanation,
    hash: string,
  ): Partial<SavedMaintenanceExplanation> {
    return {
      userVehicleId,
      component: explanation.component,
      language,
      text: explanation.text,
      condition: explanation.condition,
      wearPercent: explanation.wearPercent,
      inputHash: hash,
      generatedAt: new Date(),
    };
  }
}

function toExplanation(
  row: SavedMaintenanceExplanation,
): MaintenanceExplanation {
  return {
    component: row.component,
    text: row.text,
    condition: row.condition,
    wearPercent: row.wearPercent,
  };
}

function hasTireFields(dto: CreateMaintenanceRecordDto): boolean {
  return (
    dto.tireWidth !== undefined ||
    dto.tireAspect !== undefined ||
    dto.tireRim !== undefined ||
    dto.tireType !== undefined ||
    dto.tireDot !== undefined
  );
}
