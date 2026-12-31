import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsUUID } from 'class-validator';
import { IsR2ImageUrl } from '../../comments/validators/is-r2-image-url.validator';

export const BULK_IMAGE_MAX_IDS = 500;

export class AdminBulkUpdateVehicleImageDto {
  @ApiProperty({
    type: [String],
    description: 'Vehicle model ids to update (1 to 500).',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BULK_IMAGE_MAX_IDS)
  @IsUUID('all', { each: true })
  ids: string[];

  @ApiProperty({
    nullable: true,
    description: 'Image URL from the vehicle image upload, or null to remove.',
  })
  @IsR2ImageUrl()
  imageUrl: string | null;
}

export class AdminBulkUpdateVehicleImageResponseDto {
  @ApiProperty({ example: 12 })
  updated: number;
}
