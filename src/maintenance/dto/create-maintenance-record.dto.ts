import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  MAINTENANCE_COMPONENTS,
  MAINTENANCE_STATUSES,
  TIRE_TYPES,
} from '../maintenance-component';
import type {
  MaintenanceComponent,
  MaintenanceStatus,
  TireType,
} from '../maintenance-component';
import { ISO_DATE_PATTERN, MAX_ODOMETER_KM } from './update-mileage.dto';

const NOTES_MAX_LENGTH = 500;
const DOT_MAX_LENGTH = 10;
const MAX_TIRE_WIDTH = 400;
const MAX_TIRE_ASPECT = 100;
const MAX_TIRE_RIM = 30;

export class CreateMaintenanceRecordDto {
  @ApiProperty({ enum: MAINTENANCE_COMPONENTS })
  @IsIn(MAINTENANCE_COMPONENTS)
  component: MaintenanceComponent;

  @ApiProperty({
    enum: MAINTENANCE_STATUSES,
    description: '"unknown" means the owner does not know the service data.',
  })
  @IsIn(MAINTENANCE_STATUSES)
  status: MaintenanceStatus;

  @ApiPropertyOptional({ example: '2026-06-01' })
  @IsOptional()
  @Matches(ISO_DATE_PATTERN)
  performedAt?: string;

  @ApiPropertyOptional({ example: 120000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_ODOMETER_KM)
  kmAtService?: number;

  @ApiPropertyOptional({ example: 175, description: 'Tires only.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_TIRE_WIDTH)
  tireWidth?: number;

  @ApiPropertyOptional({ example: 70, description: 'Tires only.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_TIRE_ASPECT)
  tireAspect?: number;

  @ApiPropertyOptional({ example: 14, description: 'Tires only.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_TIRE_RIM)
  tireRim?: number;

  @ApiPropertyOptional({ enum: TIRE_TYPES, description: 'Tires only.' })
  @IsOptional()
  @IsIn(TIRE_TYPES)
  tireType?: TireType;

  @ApiPropertyOptional({ example: '2419', description: 'Tires only.' })
  @IsOptional()
  @IsString()
  @MaxLength(DOT_MAX_LENGTH)
  tireDot?: string;

  @ApiPropertyOptional({ maxLength: NOTES_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(NOTES_MAX_LENGTH)
  notes?: string;
}
