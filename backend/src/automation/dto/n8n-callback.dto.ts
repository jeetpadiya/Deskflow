import { IsMongoId, IsObject, IsOptional, IsString } from 'class-validator';

export class N8nCallbackDto {
  @IsMongoId()
  businessId: string;

  @IsString()
  event: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

