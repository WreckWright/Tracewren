import { IsBoolean, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class MarkDuplicateReportDto {
  @IsUUID()
  duplicateOfReportId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(65_536)
  rejectionReasonCiphertext?: string;
}

export class ToggleCapacityPauseDto {
  @IsBoolean()
  paused!: boolean;
}

export class DispatchOutboxDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
