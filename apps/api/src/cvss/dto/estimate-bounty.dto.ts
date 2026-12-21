import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class EstimateBountyDto {
  @IsString()
  @IsNotEmpty({ message: 'CVSS 3.1 vector string is required.' })
  @MaxLength(256)
  vector!: string;

  @IsOptional()
  @IsUUID('4', { message: 'Program ID must be a valid UUIDv4.' })
  programId?: string;
}
