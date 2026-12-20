"use client";

import { useEffect, useState } from "react";
import { Alert, Badge, Box, Button, Group, Text } from "@mantine/core";
import { DownloadIcon, ShieldIcon } from "../icons";
import { formatFingerprint } from "@/lib/security-txt";
import { fetchSecurityTxtStatus, type SecurityTxtStatusResponse } from "./security-txt-api";
import { SecurityTxtSignModal } from "./SecurityTxtSignModal";

export interface ProgramSecurityTxtPanelProps {
  orgId: string;
  programId: string;
  programSlug: string;
  visibility: string;
  /** Only the organization owner signs (FR-2.2). */
  canSign: boolean;
}

const STATUS_BADGE: Record<string, { color: string; label: string }> = {
  NOT_PUBLISHED: { color: "gray", label: "Not signed" },
  VALID: { color: "teal", label: "Signed" },
  EXPIRING_SOON: { color: "yellow", label: "Expires soon" },
  EXPIRED: { color: "red", label: "Expired" },
  KEY_REVOKED: { color: "red", label: "Signing key revoked" },
};

function formatDate(iso?: string | null): string {
  if (!iso) return "unknown";
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function ProgramSecurityTxtPanel({ orgId, programId, programSlug, visibility, canSign }: ProgramSecurityTxtPanelProps) {
  const [status, setStatus] = useState<SecurityTxtStatusResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [signOpen, setSignOpen] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!orgId || !programId || visibility !== "PUBLIC") return;
    let cancelled = false;
    fetchSecurityTxtStatus(orgId, programId)
      .then((next) => {
        if (cancelled) return;
        setStatus(next);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load security.txt status.");
      });
    return () => {
      cancelled = true;
    };
  }, [orgId, programId, visibility, reloadTick]);

  const downloadSigned = () => {
    if (!status?.signedManifest) return;
    const url = URL.createObjectURL(new Blob([status.signedManifest], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "security.txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (visibility !== "PUBLIC") {
    return (
      <Text size="xs" c="dimmed" mb="md" data-testid="security-txt-panel">
        security.txt is published for public programs only.
      </Text>
    );
  }

  const badge = STATUS_BADGE[status?.status ?? "NOT_PUBLISHED"] ?? STATUS_BADGE.NOT_PUBLISHED;
  const warn = status?.status === "EXPIRING_SOON" || status?.status === "EXPIRED" || status?.status === "KEY_REVOKED";

  return (
    <Box
      mb="md"
      p="sm"
      data-testid="security-txt-panel"
      style={{ border: "1px solid var(--border-subtle)", borderRadius: 8, backgroundColor: "var(--surface-subtle)" }}
    >
      <Group justify="space-between" align="center" wrap="wrap" gap="xs">
        <Group gap={6}>
          <ShieldIcon size={14} />
          <Text size="xs" fw={700} c="dimmed">
            SIGNED SECURITY.TXT
          </Text>
          <Badge size="sm" color={badge.color} variant="light">
            {badge.label}
          </Badge>
        </Group>
        <Group gap="xs">
          {status?.published && (
            <Button mih={44} size="xs" variant="subtle" color="gray" leftSection={<DownloadIcon size={12} />} onClick={downloadSigned}>
              Download
            </Button>
          )}
          {canSign && (
            <Button mih={44} size="xs" variant="light" color="teal" onClick={() => setSignOpen(true)}>
              {status?.published ? "Re-sign" : "Sign"}
            </Button>
          )}
        </Group>
      </Group>

      {status?.published && (
        <Text size="xs" c="dimmed" mt={6}>
          Valid until {formatDate(status.expiresAt)}
          {typeof status.daysRemaining === "number" && status.status !== "EXPIRED" ? ` (${status.daysRemaining} days left)` : ""}.
          {" "}Signer fingerprint{" "}
          <Text span ff="monospace" size="xs" style={{ wordBreak: "break-all" }}>
            {formatFingerprint(status.signerFingerprint || "")}
          </Text>
        </Text>
      )}

      {warn && (
        <Alert mt="xs" color={status?.status === "EXPIRING_SOON" ? "yellow" : "red"} variant="light" p="xs">
          {status?.status === "EXPIRING_SOON" &&
            `This manifest expires in ${status.daysRemaining} days. Sign a new one so researchers keep a valid contact.`}
          {status?.status === "EXPIRED" && "This manifest has expired and is no longer served. Sign a new one."}
          {status?.status === "KEY_REVOKED" && "The key that signed this manifest was revoked, so it is no longer served. Sign a new one."}
        </Alert>
      )}

      {!status?.published && !loadError && (
        <Text size="xs" c="dimmed" mt={6}>
          {canSign
            ? "Researchers cannot verify this program's contact details until you sign its security.txt."
            : "The organization owner has not signed this program's security.txt yet."}
        </Text>
      )}

      {loadError && (
        <Text size="xs" c="red" mt={6}>
          {loadError}
        </Text>
      )}

      {canSign && (
        <SecurityTxtSignModal
          opened={signOpen}
          onClose={() => setSignOpen(false)}
          orgId={orgId}
          programId={programId}
          programSlug={programSlug}
          onPublished={() => setReloadTick((t) => t + 1)}
        />
      )}
    </Box>
  );
}
