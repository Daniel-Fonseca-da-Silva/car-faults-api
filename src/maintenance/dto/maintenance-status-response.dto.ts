import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  MaintenanceComponent,
  MaintenanceStatus,
  TireType,
} from '../maintenance-component';
import type { MaintenanceCondition } from '../maintenance-explainer';

export class MaintenanceMileageDto {
  @ApiPropertyOptional({ nullable: true, example: 123456 })
  currentKm: number | null;

  @ApiPropertyOptional({ nullable: true, example: '2026-12-20' })
  readingDate: string | null;

  @ApiPropertyOptional({ nullable: true, example: '2020-03-15' })
  purchaseDate: string | null;
}

export class MaintenanceLatestRecordDto {
  @ApiProperty({ enum: ['saved', 'unknown'] })
  status: MaintenanceStatus;

  @ApiPropertyOptional({ nullable: true })
  performedAt: string | null;

  @ApiPropertyOptional({ nullable: true })
  kmAtService: number | null;

  @ApiPropertyOptional({ nullable: true })
  tireWidth: number | null;

  @ApiPropertyOptional({ nullable: true })
  tireAspect: number | null;

  @ApiPropertyOptional({ nullable: true })
  tireRim: number | null;

  @ApiPropertyOptional({ nullable: true })
  tireType: TireType | null;

  @ApiPropertyOptional({ nullable: true })
  tireDot: string | null;

  @ApiProperty({ example: '2026-12-20T10:00:00.000Z' })
  recordedAt: Date;
}

export class MaintenanceItemDto {
  @ApiProperty()
  component: MaintenanceComponent;

  @ApiPropertyOptional({ nullable: true, type: MaintenanceLatestRecordDto })
  latest: MaintenanceLatestRecordDto | null;
}

export class MaintenanceStatusResponseDto {
  @ApiProperty({ type: MaintenanceMileageDto })
  mileage: MaintenanceMileageDto;

  @ApiProperty({ type: MaintenanceItemDto, isArray: true })
  items: MaintenanceItemDto[];
}

export class MaintenanceExplanationDto {
  @ApiProperty()
  component: MaintenanceComponent;

  @ApiProperty()
  text: string;

  @ApiProperty({ enum: ['good', 'attention', 'critical'] })
  condition: MaintenanceCondition;

  @ApiProperty({ nullable: true, example: 75 })
  wearPercent: number | null;
}

export class MaintenanceExplanationsResponseDto {
  @ApiProperty({ type: MaintenanceExplanationDto, isArray: true })
  explanations: MaintenanceExplanationDto[];
}
