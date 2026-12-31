import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { VehicleModel } from '../../vehicle-models/entities/vehicle-model.entity';

/**
 * Uniqueness on (userId, brand, model, year, engine) among non-deleted rows
 * is enforced by the partial index created in
 * `FixUserVehiclesUniqueIndex1784317671617`, not by a `@Unique` decorator
 * here — a plain TypeORM unique constraint can't exclude soft-deleted rows.
 */
@Entity('user_vehicles')
export class UserVehicle {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'vehicle_model_id', type: 'uuid', nullable: true })
  vehicleModelId: string | null;

  @ManyToOne(() => VehicleModel, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'vehicle_model_id' })
  vehicleModel: VehicleModel | null;

  @Column()
  brand: string;

  @Column()
  model: string;

  @Column({ type: 'int' })
  year: number;

  @Column()
  engine: string;

  @Column({ type: 'varchar', nullable: true })
  name: string | null;

  @Column({ type: 'int', nullable: true })
  doors: number | null;

  @Column({ name: 'current_km', type: 'int', nullable: true })
  currentKm: number | null;

  // `YYYY-MM-DD`: the date the owner reported `currentKm`.
  @Column({ name: 'km_updated_at', type: 'date', nullable: true })
  kmUpdatedAt: string | null;

  // `YYYY-MM-DD`: when the owner bought the vehicle. Used as the service date
  // for time-based rules when a component has no service date of its own.
  @Column({ name: 'purchase_date', type: 'date', nullable: true })
  purchaseDate: string | null;

  @CreateDateColumn({ name: 'created_at', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date | null;
}
