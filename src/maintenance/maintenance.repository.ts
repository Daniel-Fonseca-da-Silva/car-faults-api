import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, In, Repository } from 'typeorm';
import { MaintenanceRecord } from './entities/maintenance-record.entity';
import { SavedMaintenanceExplanation } from './entities/saved-maintenance-explanation.entity';
import type { MaintenanceComponent } from './maintenance-component';

@Injectable()
export class MaintenanceRepository {
  constructor(
    @InjectRepository(MaintenanceRecord)
    private readonly repository: Repository<MaintenanceRecord>,
    @InjectRepository(SavedMaintenanceExplanation)
    private readonly explanations: Repository<SavedMaintenanceExplanation>,
  ) {}

  /** Latest record per component for one vehicle, newest first within each. */
  findLatestByVehicle(userVehicleId: string): Promise<MaintenanceRecord[]> {
    return this.repository
      .createQueryBuilder('record')
      .distinctOn(['record.component'])
      .where('record.userVehicleId = :userVehicleId', { userVehicleId })
      .orderBy('record.component', 'ASC')
      .addOrderBy('record.createdAt', 'DESC')
      .getMany();
  }

  create(data: Partial<MaintenanceRecord>): MaintenanceRecord {
    return this.repository.create(data);
  }

  save(record: MaintenanceRecord): Promise<MaintenanceRecord> {
    return this.repository.save(record);
  }

  findExplanations(
    userVehicleId: string,
    language: string,
  ): Promise<SavedMaintenanceExplanation[]> {
    return this.explanations.find({ where: { userVehicleId, language } });
  }

  /** Explanations of this vehicle saved in any language other than `language`. */
  findExplanationsInOtherLanguages(
    userVehicleId: string,
    language: string,
  ): Promise<SavedMaintenanceExplanation[]> {
    return this.explanations.find({
      where: { userVehicleId, language: Not(language) },
    });
  }

  /** Inserts or replaces the explanations of the given components. */
  async saveExplanations(
    rows: Omit<Partial<SavedMaintenanceExplanation>, 'userVehicle'>[],
  ): Promise<void> {
    if (rows.length === 0) return;
    await this.explanations.upsert(rows, {
      conflictPaths: ['userVehicleId', 'component', 'language'],
    });
  }

  /** Removes the saved explanations of this language that are not in `components`. */
  async deleteExplanationsExcept(
    userVehicleId: string,
    language: string,
    components: MaintenanceComponent[],
  ): Promise<void> {
    if (components.length === 0) {
      await this.explanations.delete({ userVehicleId, language });
      return;
    }
    await this.explanations.delete({
      userVehicleId,
      language,
      component: Not(In(components)),
    });
  }
}
