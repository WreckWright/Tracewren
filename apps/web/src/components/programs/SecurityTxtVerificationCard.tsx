"use client";

import { useEffect, useState } from "react";
import { Alert, Anchor, Badge, Box, Button, Card, Group, List, Stack, Text } from "@mantine/core";
import { CheckIcon, LockIcon, ShieldIcon } from "@/components/workspace/icons";
import { formatFingerprint, verifySecurityTxtInBrowser, type BrowserVerificationResult } from "@/lib/security-txt";

interface PublicSecurityTxtRecord {
  slug: string;
  organizationName: string;
  organizationDomain: string | null;
  domainVerified: boolean;
  signedManifest: string;
  signerFingerprint: string;
  signerPublicKeyArmor: string;
  signedAt: string;
  expiresAt: string;
  status: "VALID" | "EXPIRING_SOON" | "EXPIRED" | "KEY_REVOKED" | "SIGNATURE_INVALID";
  crossCheckUrl: string | null;
}

const SERVER_STATUS: Record<PublicSecurityTxtRecord["status"], { color: string; label: string }> = {
  VALID: { color: "teal", label: "Signature valid" },
  EXPIRING_SOON: { color: "yellow", label: "Valid, expiring soon" },
  EXPIRED: { color: "red", label: "Expired" },
  KEY_REVOKED: { color: "red", label: "Signing key revoked" },
  SIGNATURE_INVALID: { color: "red", label: "Signature invalid" },
};

function CheckRow({ ok, label }: { ok: boolean; label: string }) {
  return (
    <List.Item
      icon={
        ok ? (
          <CheckIcon size={14} color="var(--heading-accent)" />
        ) : (
          <Box component="span" aria-hidden style={{ display: "inline-block", width: 14, height: 2, marginTop: 6, backgroundColor: "var(--mantine-color-red-6)" }} />
        )
      }
    >
      <Text size="sm" c={ok ? undefined : "red"}>
        <Text span fw={600}>
          {ok ? "Pass" : "Fail"}:
        </Text>{" "}
        {label}
      </Text>
    </List.Item>
  );
}

export function SecurityTxtVerificationCard({ slug }: { slug: string }) {
  const [record, setRecord] = useState<PublicSecurityTxtRecord | null>(null);
  const [state, setState] = useState<"loading" | "missing" | "ready" | "error">("loading");
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<BrowserVerificationResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/v1/public/programs/${encodeURIComponent(slug)}/security-txt`)
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 404) {
          setState("missing");
          return;
        }
        if (!res.ok) throw new Error("unavailable");
        const body = (await res.json().catch(() => null)) as PublicSecurityTxtRecord | null;
        if (
          !body ||
          typeof body.signedManifest !== "string" ||
          typeof body.signerFingerprint !== "string" ||
          !(body.status in SERVER_STATUS)
        ) {
          throw new Error("malformed");
        }
        setRecord(body);
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const runVerification = async () => {
    if (!record) return;
    setVerifying(true);
    try {
      setResult(
        await verifySecurityTxtInBrowser({
          signedManifest: record.signedManifest,
          signerPublicKeyArmor: record.signerPublicKeyArmor,
          advertisedFingerprint: record.signerFingerprint,
          expectedCanonicalUrl: `${window.location.origin}/api/v1/programs/${encodeURIComponent(slug)}/security.txt`,
        }),
      );
    } finally {
      setVerifying(false);
    }
  };

  const fileUrl = `/api/v1/programs/${encodeURIComponent(slug)}/security.txt`;

  return (
    <Card
      p="lg"
      radius="md"
      mt="lg"
      data-testid="security-txt-verification"
      style={{ backgroundColor: "var(--surface-card)", border: "1px solid var(--border-contrast)" }}
    >
      <Stack gap="sm">
        <Group gap="xs">
          <ShieldIcon size={18} color="var(--heading-accent)" />
          <Text fw={700} style={{ color: "var(--text-primary)" }}>
            Signed security.txt
          </Text>
          {record && (
            <Badge size="sm" variant="light" color={SERVER_STATUS[record.status].color}>
              {SERVER_STATUS[record.status].label}
            </Badge>
          )}
        </Group>

        {state === "loading" && <Text size="sm" c="dimmed">Loading signature details.</Text>}
        {state === "missing" && (
          <Text size="sm" c="dimmed">
            This program has not published a signed security.txt yet, so its contact details cannot be verified by signature.
          </Text>
        )}
        {state === "error" && <Text size="sm" c="red">Signature details are unavailable right now.</Text>}

        {state === "ready" && record && (
          <>
            <Text size="sm" c="dimmed">
              Signed by the owner of {record.organizationName} on {new Date(record.signedAt).toLocaleDateString()}, valid until{" "}
              {new Date(record.expiresAt).toLocaleDateString()}.
            </Text>
            <Box>
              <Text size="xs" fw={700} c="dimmed" mb={2}>
                SIGNING KEY FINGERPRINT (SHA-256)
              </Text>
              <Text ff="monospace" size="sm" style={{ wordBreak: "break-word", color: "var(--text-primary)" }}>
                {formatFingerprint(record.signerFingerprint)}
              </Text>
            </Box>
            <Text size="xs" c="dimmed">
              {record.crossCheckUrl ? (
                <>
                  To rule out a compromised platform, compare this fingerprint with the one published at{" "}
                  <Anchor href={record.crossCheckUrl} target="_blank" rel="noopener noreferrer" size="xs">
                    {record.crossCheckUrl}
                  </Anchor>
                  .
                </>
              ) : (
                "This organization has not verified a domain, so there is no independent copy of the fingerprint to compare against."
              )}
            </Text>
            <Group gap="sm" wrap="wrap">
              <Button mih={44} size="sm" color="teal" leftSection={<LockIcon size={14} />} loading={verifying} onClick={() => void runVerification()}>
                Verify in my browser
              </Button>
              <Button mih={44} size="sm" variant="subtle" color="gray" component="a" href={fileUrl} target="_blank" rel="noopener noreferrer">
                View signed file
              </Button>
            </Group>

            {result && (
              <Alert color={result.trusted ? "teal" : "red"} variant="light" title={result.trusted ? "Verified in your browser" : "Verification failed"}>
                <List spacing={4} size="sm">
                  <CheckRow ok={result.fingerprintMatches} label="the signing key matches the fingerprint shown above" />
                  <CheckRow ok={result.signatureValid} label="the signature covers the file exactly as served" />
                  <CheckRow ok={result.canonicalMatches} label="the file names this program's address as its canonical location" />
                  <CheckRow ok={result.notExpired} label="the file has not expired" />
                </List>
                {result.error && (
                  <Text size="xs" mt={6}>
                    {result.error}
                  </Text>
                )}
              </Alert>
            )}
          </>
        )}
      </Stack>
    </Card>
  );
}
