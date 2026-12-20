"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Group, Paper, Progress, Stack, Text, TextInput } from "@mantine/core";
import { ShieldIcon } from "../icons";
import {
  EMERGENCY_GRANT_MAX_BYTES,
  fetchQuotaUsage,
  formatBytes,
  grantEmergencyReserve,
  type QuotaUsage,
  type QuotaWarning,
} from "./quota-api";

const WARNING_TEXT: Record<QuotaWarning, { color: string; title: string; body: string }> = {
  INTAKE_QUOTA_90_PERCENT: {
    color: "yellow",
    title: "Report storage is 90% full",
    body: "New reports and attachments stop at 95%. Replies from researchers on open reports keep working.",
  },
  NEW_REPORT_INTAKE_QUOTA_EXCEEDED: {
    color: "red",
    title: "New reports are paused",
    body: "Report storage reached 95%, so new reports and attachments are refused. The last 5% is kept for researcher replies.",
  },
  SECURITY_RESERVE_80_PERCENT: {
    color: "yellow",
    title: "Security storage is 80% full",
    body: "Triage notes, fix records and audit entries use this space.",
  },
  SECURITY_RESERVE_PRIORITY0_ONLY: {
    color: "orange",
    title: "Only critical security actions are accepted",
    body: "The last 300 KiB is kept for revocations, closures, failed retests and researcher replies.",
  },
  READ_ONLY_CAPACITY_LOCK: {
    color: "red",
    title: "This workspace is read-only",
    body: "Security storage is full. The owner can add emergency space below.",
  },
};

const barColor = (percent: number) => (percent >= 95 ? "red" : percent >= 80 ? "yellow" : "teal");

function UsageRow({ label, used, quota, percent }: { label: string; used: string; quota: string; percent: number }) {
  return (
    <Stack gap={4}>
      <Group justify="space-between" wrap="nowrap" gap="xs">
        <Text size="sm" fw={600}>{label}</Text>
        <Text size="xs" c="dimmed">{formatBytes(used)} of {formatBytes(quota)}</Text>
      </Group>
      <Progress value={Math.min(100, percent)} color={barColor(percent)} size="md" aria-label={`${label}: ${percent}% used`} />
    </Stack>
  );
}

/** FR-8.4 storage usage for the active organization, with the SRS warnings and the owner's emergency grant. */
export function StorageQuotaPanel({ orgId, role }: { orgId: string; role: string }) {
  const [usage, setUsage] = useState<QuotaUsage | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [grantError, setGrantError] = useState<string | null>(null);
  const [granted, setGranted] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchQuotaUsage(orgId).then(
      (next) => {
        if (cancelled) return;
        setUsage(next);
        setLoadError(null);
      },
      (err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load storage usage.");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [orgId, reloadKey]);

  if (loadError) return <Text size="sm" c="dimmed">{loadError}</Text>;
  if (!usage) return null;

  const reserveWarning = usage.warnings.some((w) => w === "SECURITY_RESERVE_PRIORITY0_ONLY" || w === "READ_ONLY_CAPACITY_LOCK");
  const canGrant =
    role === "ORG_OWNER" && reserveWarning && Number(usage.reserve.emergencyGrantedBytes) < EMERGENCY_GRANT_MAX_BYTES;
  const codeValid = /^\d{6}$/.test(code.replace(/\s+/g, ""));

  const grant = async () => {
    setBusy(true);
    setGrantError(null);
    try {
      await grantEmergencyReserve(orgId, code.replace(/\s+/g, ""));
      setCode("");
      setGranted(true);
      setReloadKey((k) => k + 1);
    } catch (err: unknown) {
      setGrantError(err instanceof Error ? err.message : "Emergency space could not be granted.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Paper withBorder radius="md" p="lg" data-testid="storage-quota-panel">
      <Stack gap="md">
        <Group gap="xs">
          <ShieldIcon />
          <Text fw={700}>Storage</Text>
        </Group>
        {usage.warnings.map((w) => (
          <Alert key={w} color={WARNING_TEXT[w].color} title={WARNING_TEXT[w].title} data-testid={`quota-warning-${w}`}>
            {WARNING_TEXT[w].body}
          </Alert>
        ))}
        <UsageRow label="Reports and replies" used={usage.intake.usedBytes} quota={usage.intake.quotaBytes} percent={usage.intake.percent} />
        <UsageRow label="Security records" used={usage.reserve.usedBytes} quota={usage.reserve.quotaBytes} percent={usage.reserve.percent} />
        <UsageRow label="Attachments" used={usage.r2.usedBytes} quota={usage.r2.quotaBytes} percent={usage.r2.percent} />
        {granted && <Alert color="teal">Added 1 MiB of emergency security space.</Alert>}
        {canGrant && (
          <Stack gap="xs">
            <Text size="sm">
              Add 1 MiB of emergency security space (up to 2 MiB in total). Confirm with your authenticator code.
            </Text>
            <Group align="flex-end" gap="sm" wrap="wrap">
              <TextInput
                label="Authenticator code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={7}
                value={code}
                onChange={(e) => setCode(e.currentTarget.value)}
                style={{ flex: 1, minWidth: 160 }}
              />
              <Button mih={44} color="teal" loading={busy} disabled={!codeValid} onClick={() => void grant()}>
                Add 1 MiB
              </Button>
            </Group>
            {grantError && <Alert color="red">{grantError}</Alert>}
          </Stack>
        )}
      </Stack>
    </Paper>
  );
}
