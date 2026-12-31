import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UserVehicle } from '../../user-vehicles/entities/user-vehicle.entity';
import type { MaintenanceComponent } from '../maintenance-component';
import type { MaintenanceCondition } from '../maintenance-explainer';

/**
 * The AI explanation of one component for one of the owner's vehicles, kept so
 * the AI is not asked again on every visit. `inputHash` is the fingerprint of
 * the data it was generated from: when that data changes, the row is stale and
 * is regenerated. `wearPercent` is null when the AI had too little data.
 */
@Entity('maintenance_explanations')
export class SavedMaintenanceExplanation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_vehicle_id' })
  userVehicleId: string;

  @ManyToOne(() => UserVehicle, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_vehicle_id' })
  userVehicle: UserVehicle;

  @Column({ type: 'varchar', length: 40 })
  component: MaintenanceComponent;

  @Column({ type: 'varchar', length: 10 })
  language: string;

  @Column({ type: 'varchar', length: 500 })
  text: string;

  @Column({ name: 'estimate_condition', type: 'varchar', length: 10 })
  condition: MaintenanceCondition;

  @Column({ name: 'wear_percent', type: 'int', nullable: true })
  wearPercent: number | null;

  @Column({ name: 'input_hash', type: 'varchar', length: 64 })
  inputHash: string;

  @Column({ name: 'generated_at', type: 'timestamp', precision: 3 })
  generatedAt: Date;
}
