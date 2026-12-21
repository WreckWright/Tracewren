import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

export const MAX_ATTACHMENT_BYTES = 26_214_400; // 25 MiB per SRS FR-3.5b
export const MAX_ATTACHMENTS_PER_REPORT = 10;

export class ReserveAttachmentUploadDto {
  @IsInt()
  @Min(1)
  @Max(MAX_ATTACHMENT_BYTES)
  exactCiphertextBytes!: number;

  @IsString()
  @Matches(/^[a-fA-F0-9]{64}$/, { message: 'ciphertextSha256 must be a 64-character hex SHA-256 digest' })
  ciphertextSha256!: string;

  @IsOptional()
  @IsUUID('4')
  submissionSessionId?: string;
}

export class CommitAttachmentDto {
  @IsUUID('4')
  reservationId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(8192)
  originalFilenameCiphertext!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(16384)
  encryptedFileKeyPacket!: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  mimeType?: string;
}
