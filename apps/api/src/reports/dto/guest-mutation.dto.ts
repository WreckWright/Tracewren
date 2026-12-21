import { IsIn, IsInt, IsISO8601, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength, Min } from 'class-validator';

export const GUEST_MUTATION_ACTIONS = [
  'POST_COMMENT',
  'WITHDRAW_REPORT',
  'VERIFIED_RESEARCHER',
  'RETEST_FAILED',
] as const;

export type GuestBodyAction = (typeof GUEST_MUTATION_ACTIONS)[number];

export class GuestMutateReportDto {
  @IsIn(GUEST_MUTATION_ACTIONS, {
    message: 'action must be one of POST_COMMENT, WITHDRAW_REPORT, VERIFIED_RESEARCHER, RETEST_FAILED',
  })
  action!: GuestBodyAction;

  @IsInt()
  @Min(1)
  stateVersion!: number;

  @IsOptional()
  @IsUUID('4')
  remediationRecordId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200000)
  encryptedBody?: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-fA-F0-9]{64}$/, { message: 'payloadSha256 must be a 64-character hex SHA-256 string' })
  payloadSha256!: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-fA-F0-9]{32}$/, { message: 'nonce must be a 32-character hex 128-bit string' })
  nonce!: string;

  @IsISO8601()
  issuedAt!: string;

  @IsISO8601()
  expiresAt!: string;
}

export class GuestRotateTokenDto {
  @IsInt()
  @Min(1)
  stateVersion!: number;

  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-fA-F0-9]{64}$/, { message: 'payloadSha256 must be a 64-character hex SHA-256 string' })
  payloadSha256!: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-fA-F0-9]{32}$/, { message: 'nonce must be a 32-character hex 128-bit string' })
  nonce!: string;

  @IsISO8601()
  issuedAt!: string;

  @IsISO8601()
  expiresAt!: string;
}
