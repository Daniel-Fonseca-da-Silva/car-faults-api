import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { CursorPaginationQueryDto } from '../../common/pagination/cursor-query.dto';
import { FuelType } from '../../vehicle-models/enums/fuel-type.enum';

export enum AdminVehicleModelSort {
  NEWEST = 'newest',
  OLDEST = 'oldest',
}

export class AdminListVehicleModelsQueryDto extends CursorPaginationQueryDto {
  @ApiPropertyOptional({ example: 20, minimum: 1, maximum: 100, default: 20 })
  declare limit?: number;

  @ApiPropertyOptional({ example: 'Volkswagen' })
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiPropertyOptional({ example: 'Polo' })
  @IsOptional()
  @IsString()
  model?: string;

  @ApiPropertyOptional({ example: 'Polo 6N1' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: '1.0' })
  @IsOptional()
  @IsString()
  engine?: string;

  @ApiPropertyOptional({ example: 3, minimum: 1, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  doors?: number;

  @ApiPropertyOptional({ enum: FuelType, example: FuelType.DIESEL })
  @IsOptional()
  @IsEnum(FuelType)
  fuelType?: FuelType;

  @ApiPropertyOptional({
    enum: ['true', 'false'],
    description:
      'Filter by image presence: "true" only with image_url, "false" only without.',
    example: 'false',
  })
  @IsOptional()
  @IsIn(['true', 'false'])
  hasImage?: 'true' | 'false';

  @ApiPropertyOptional({
    enum: AdminVehicleModelSort,
    description:
      'Sort by model year first: "newest" (descending) or "oldest" (ascending). Omit for alphabetical order by brand and model. Use the same sort for every page of a cursor.',
    example: AdminVehicleModelSort.NEWEST,
  })
  @IsOptional()
  @IsEnum(AdminVehicleModelSort)
  sort?: AdminVehicleModelSort;
}
