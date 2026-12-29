import {
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class UpdateProfileDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  @Matches(/\S/)
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @ValidateIf(
    (o: UpdateProfileDto) => o.avatarUrl !== null && o.avatarUrl !== '',
  )
  @IsString()
  @IsUrl({ require_protocol: true })
  avatarUrl?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(500)
  about?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(120)
  location?: string;
}
