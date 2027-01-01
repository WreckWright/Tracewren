import { ArrayMaxSize, Equals, IsArray, IsNumberString, IsOptional, IsString, IsUUID, Length, Matches, MaxLength } from 'class-validator';

export class ReplaceAuthenticatorDto {
  @IsString()
  @MaxLength(128)
  password!: string;

  @Matches(/^[A-Za-z0-9 -]{16,24}$/, { message: 'Enter the recovery code as it was shown, for example ABCD-EFGH-JKMN-PQRS.' })
  recoveryCode!: string;

  @IsString()
  @MaxLength(128)
  totpSecret!: string;

  @IsNumberString()
  @Length(6, 6, { message: 'The code has 6 digits.' })
  totpCode!: string;
}

export class AcceptConsentDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  acceptedTermsVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  acceptedPrivacyVersion?: string;
}

export class DeleteAccountDto {
  @IsString()
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsNumberString()
  @Length(6, 6, { message: 'The code has 6 digits.' })
  totpCode?: string;

  @IsString()
  @Equals('DELETE', { message: 'Type DELETE to confirm account deletion.' })
  confirmation!: string;

  /** Workspaces that close because nobody else works there. Each one has to be named. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID(undefined, { each: true })
  closeWorkspaces?: string[];
}

export class ExportPageDto {
  @IsOptional()
  @IsUUID()
  after?: string;
}

export class ExportMessagesDto extends ExportPageDto {
  @IsUUID()
  organizationId!: string;
}
