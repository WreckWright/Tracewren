import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const LEGAL_DOCUMENTS = { terms: 'TERMS', privacy: 'PRIVACY' } as const;
export type LegalSlug = keyof typeof LEGAL_DOCUMENTS;

export interface LegalDocument {
  document: (typeof LEGAL_DOCUMENTS)[LegalSlug];
  version: string;
  markdown: string;
  sha256: string;
}

/** Reads a published document, or null while the owner has not supplied one. See apps/api/legal/README.md. */
export function readLegalDocument(slug: LegalSlug): LegalDocument | null {
  const dir = process.env.LEGAL_DIR?.trim() || join(process.cwd(), 'legal');
  let raw: string;
  try {
    raw = readFileSync(join(dir, `${slug}.md`), 'utf8');
  } catch {
    return null;
  }
  const newline = raw.indexOf('\n');
  const version = /^version:\s*(\S{1,40})\s*$/i.exec(newline === -1 ? raw : raw.slice(0, newline))?.[1];
  const markdown = newline === -1 ? '' : raw.slice(newline + 1).trim();
  if (!version || !markdown) return null;
  return { document: LEGAL_DOCUMENTS[slug], version, markdown, sha256: createHash('sha256').update(raw, 'utf8').digest('hex') };
}

export interface ConsentInput {
  acceptedTermsVersion?: string;
  acceptedPrivacyVersion?: string;
}

/** Every published document must be accepted in its current version. Unpublished ones are not mentioned at all. */
export function requireConsent(input: ConsentInput, slugs: readonly LegalSlug[] = ['terms', 'privacy']): LegalDocument[] {
  const wanted: Array<[LegalSlug, string | undefined]> = [
    ['terms', input.acceptedTermsVersion],
    ['privacy', input.acceptedPrivacyVersion],
  ];
  return wanted.filter(([slug]) => slugs.includes(slug)).flatMap(([slug, accepted]) => {
    const current = readLegalDocument(slug);
    if (!current) return [];
    if (accepted !== current.version) {
      throw new BadRequestException({
        code: 'CONSENT_REQUIRED',
        message: `Read and accept the current ${slug === 'terms' ? 'Terms of Use' : 'Privacy Policy'} to continue.`,
      });
    }
    return [current];
  });
}

export async function recordConsent(tx: Prisma.TransactionClient, userId: string, documents: LegalDocument[]): Promise<void> {
  if (documents.length === 0) return;
  await tx.userConsent.createMany({
    data: documents.map((d) => ({ userId, document: d.document, version: d.version, textSha256: d.sha256 })),
    skipDuplicates: true, // a second click on Accept
  });
}

export interface PendingConsentStatus {
  required: boolean;
  pending: { terms: string | null; privacy: string | null };
}

/**
 * Checks whether the user still needs to accept a newly published version of Terms or Privacy.
 * When a document is not published (null), nothing is required. The version decides: one acceptance per version is
 * stored, and apps/api/legal/README.md asks for a new version whenever the text changes.
 */
export async function findPendingConsents(
  prisma: { userConsent: { findMany: (args: { where: { userId: string }; select: { document: true; version: true } }) => Promise<Array<{ document: string; version: string }>> } },
  userId: string,
): Promise<PendingConsentStatus> {
  const currentTerms = readLegalDocument('terms');
  const currentPrivacy = readLegalDocument('privacy');
  if (!currentTerms && !currentPrivacy) {
    return { required: false, pending: { terms: null, privacy: null } };
  }
  const existing = await prisma.userConsent.findMany({
    where: { userId },
    select: { document: true, version: true },
  });
  const hasAccepted = (doc: LegalDocument | null) =>
    !doc || existing.some((row) => row.document === doc.document && row.version === doc.version);

  const pendingTerms = hasAccepted(currentTerms) ? null : currentTerms!.version;
  const pendingPrivacy = hasAccepted(currentPrivacy) ? null : currentPrivacy!.version;
  return {
    required: Boolean(pendingTerms || pendingPrivacy),
    pending: { terms: pendingTerms, privacy: pendingPrivacy },
  };
}
