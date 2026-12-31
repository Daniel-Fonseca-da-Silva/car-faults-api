import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { LookupLocale } from '../../common/enums/lookup-locale.enum';

export class ExplainMaintenanceDto {
  @ApiProperty({
    enum: LookupLocale,
    description: 'Language of the explanations, e.g. the app locale.',
    example: LookupLocale.PtBr,
  })
  @IsEnum(LookupLocale)
  language: LookupLocale;
}
