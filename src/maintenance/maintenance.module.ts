import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserVehiclesModule } from '../user-vehicles/user-vehicles.module';
import { MaintenanceRecord } from './entities/maintenance-record.entity';
import { SavedMaintenanceExplanation } from './entities/saved-maintenance-explanation.entity';
import { MaintenanceController } from './maintenance.controller';
import { MaintenanceRepository } from './maintenance.repository';
import { MAINTENANCE_EXPLAINER } from './maintenance-explainer';
import { HttpMaintenanceExplainer } from './http-maintenance-explainer';
import { HttpMaintenanceTranslator } from './http-maintenance-translator';
import { MAINTENANCE_TRANSLATOR } from './maintenance-translator';
import { MaintenanceService } from './maintenance.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([MaintenanceRecord, SavedMaintenanceExplanation]),
    UserVehiclesModule,
  ],
  controllers: [MaintenanceController],
  providers: [
    MaintenanceRepository,
    MaintenanceService,
    { provide: MAINTENANCE_EXPLAINER, useClass: HttpMaintenanceExplainer },
    { provide: MAINTENANCE_TRANSLATOR, useClass: HttpMaintenanceTranslator },
  ],
})
export class MaintenanceModule {}
