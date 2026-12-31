import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UserVehicle } from '../../user-vehicles/entities/user-vehicle.entity';
import type {
  MaintenanceComponent,
  MaintenanceStatus,
  TireType,
} from '../maintenance-component';

/**
 * One service or part record. Append-only: the latest row per component is the
 * current state of that part. Dates are `YYYY-MM-DD` strings (pg `date`).
 */
@Entity('maintenance_records')
export class MaintenanceRecord {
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
  status: MaintenanceStatus;

  @Column({ name: 'performed_at', type: 'date', nullable: true })
  performedAt: string | null;

  @Column({ name: 'km_at_service', type: 'int', nullable: true })
  kmAtService: number | null;

  @Column({ name: 'tire_width', type: 'int', nullable: true })
  tireWidth: number | null;

  @Column({ name: 'tire_aspect', type: 'int', nullable: true })
  tireAspect: number | null;

  @Column({ name: 'tire_rim', type: 'int', nullable: true })
  tireRim: number | null;

  @Column({ name: 'tire_type', type: 'varchar', length: 20, nullable: true })
  tireType: TireType | null;

  @Column({ name: 'tire_dot', type: 'varchar', length: 10, nullable: true })
  tireDot: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 20, default: 'user' })
  source: string;

  @CreateDateColumn({ name: 'created_at', precision: 3 })
  createdAt: Date;
}
