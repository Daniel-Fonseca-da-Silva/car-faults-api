import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';

export const MAX_ODOMETER_KM = 2_000_000;
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class UpdateMileageDto {
  @ApiProperty({ example: 123456, minimum: 0, maximum: MAX_ODOMETER_KM })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_ODOMETER_KM)
  currentKm: number;

  @ApiProperty({
    description: 'Date the odometer reading was taken, YYYY-MM-DD.',
    example: '2026-12-20',
  })
  @Matches(ISO_DATE_PATTERN)
  readingDate: string;

  @ApiPropertyOptional({
    description: 'Date the vehicle was bought, YYYY-MM-DD.',
    example: '2020-03-15',
  })
  @IsOptional()
  @Matches(ISO_DATE_PATTERN)
  purchaseDate?: string;
}
