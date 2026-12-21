import { IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';

export class CompleteOnboardingDto {
  @IsUUID('4', { message: 'Organization ID must be a valid UUIDv4.' })
  organizationId: string;

  @IsOptional()
  @IsString({ message: 'Domain must be a string.' })
  @MaxLength(255)
  domain?: string;

  @IsOptional()
  @IsString({ message: 'TOTP secret must be a string.' })
  @MaxLength(128)
  totpSecret?: string;

  @IsOptional()
  @IsString({ message: 'TOTP code must be a string.' })
  @Length(6, 6, { message: 'TOTP code must be 6 digits.' })
  totpCode?: string;

  @IsOptional()
  @IsString({ message: 'Recovery public key must be an ASCII-armored OpenPGP v6 key.' })
  @MaxLength(20000)
  recoveryPublicKey?: string;
}
