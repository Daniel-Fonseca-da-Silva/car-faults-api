import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class AdminVehicleModelMatchQueryDto {
  @ApiProperty({
    enum: ['name', 'model'],
    description:
      '"name" matches the exact name. "model" matches the exact brand and model.',
  })
  @IsIn(['name', 'model'])
  by!: 'name' | 'model';

  @ApiPropertyOptional({ example: 'Polo 6N1' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional({ example: 'Volkswagen' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  brand?: string;

  @ApiPropertyOptional({ example: 'Polo' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  model?: string;
}
