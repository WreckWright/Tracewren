"use client";

import { useEffect, useState } from "react";
import { Alert, Badge, Box, Card, Group, Loader, Stack, Text } from "@mantine/core";
import { ReportItem } from "../../types";

export interface ReportActivityTabProps {
  report: ReportItem;
}

/** One row of the tenant audit ledger, as GET /api/v1/audit/events returns it (no salts, no content). */
export interface ReportAuditEvent {
  id: string;
  reportId: string | null;
  tenantSeqNo: string;
  actorType: string;
  action: string;
  eventDigest: string;
  timestamp: string;
}

const ACTION_LABELS: Record<string, string> = {
  REPORT_SUBMITTED: "Report submitted",
  REPORT_STATE_CHANGED: "State changed",
  CANCEL_PROPOSED_FIX: "Proposed fix cancelled",
  GUEST_COMMENT_POSTED: "Researcher comment posted",
  CVSS_ASSESSED: "CVSS assessed",
  ATTACHMENT_COMMITTED: "Encrypted attachment added",
  DISCUSSION_MESSAGE_POSTED: "Encrypted message posted",
  REMEDIATION_PROPOSED: "Fix proposed",
  REMEDIATION_UPDATED: "Fix evidence updated",
  REMEDIATION_DEPLOYED: "Fix deployment recorded",
  RETEST_FAILED: "Retest failed",
  VERIFIED_INTERNAL: "Fix verified by the team",
  VERIFIED_RESEARCHER: "Fix verified by the researcher",
  GUEST_TOKEN_ROTATED: "Researcher link rotated",
};

export function actionLabel(action: string): string {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  const words = action.toLowerCase().replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function isAuditEvent(value: unknown): value is ReportAuditEvent {
  const v = value as ReportAuditEvent;
  return !!v && typeof v.id === "string" && typeof v.action === "string" && typeof v.timestamp === "string";
}

export async function fetchReportAuditEvents(reportUuid: string): Promise<ReportAuditEvent[]> {
  const res = await fetch(`/api/v1/audit/events?reportId=${encodeURIComponent(reportUuid)}&limit=100`, { credentials: "include" });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(body)) {
    throw new Error(`The activity log could not be loaded (HTTP ${res.status}).`);
  }
  return body.filter(isAuditEvent);
}

type LoadState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; events: ReportAuditEvent[] };

export function ReportActivityTab({ report }: ReportActivityTabProps) {
  const reportUuid = report.uuid;
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    if (!reportUuid) return;
    let cancelled = false;
    fetchReportAuditEvents(reportUuid).then(
      (events) => {
        if (!cancelled) setState({ kind: "ready", events });
      },
      (err: unknown) => {
        if (!cancelled) setState({ kind: "error", message: err instanceof Error ? err.message : String(err) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [reportUuid]);

  return (
    <Stack gap="md">
      <Text size="md" fw={700} style={{ color: "var(--text-primary)" }}>
        Activity log
      </Text>
      <Text size="sm" c="dimmed">
        Every change to this report is written to the organization&apos;s hash-chained audit ledger. Entries hold no
        report content.
      </Text>

      <Card p="md" radius="sm" style={{ backgroundColor: "var(--surface-card)", border: "1px solid var(--border-subtle)", maxWidth: 700 }}>
        {!reportUuid ? (
          <Text size="sm" c="dimmed">This report has not been saved to the server, so it has no activity yet.</Text>
        ) : state.kind === "loading" ? (
          <Group gap="xs">
            <Loader size="xs" />
            <Text size="sm" c="dimmed">Loading activity</Text>
          </Group>
        ) : state.kind === "error" ? (
          <Alert color="red" title="Activity unavailable">{state.message}</Alert>
        ) : state.events.length === 0 ? (
          <Text size="sm" c="dimmed">No activity has been recorded for this report yet.</Text>
        ) : (
          <Stack gap="sm" component="ol" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {state.events.map((event) => (
              <Box
                key={event.id}
                component="li"
                p="xs"
                style={{ backgroundColor: "var(--surface-subtle)", borderRadius: 6, border: "1px solid var(--border-subtle)" }}
              >
                <Group justify="space-between" align="center" wrap="wrap" gap="xs">
                  <Text size="xs" fw={600}>{actionLabel(event.action)}</Text>
                  <Badge size="xs" variant="light" color="gray">#{event.tenantSeqNo}</Badge>
                </Group>
                <Text size="11px" c="dimmed" mt={4}>
                  {new Date(event.timestamp).toLocaleString()} · {event.actorType.toLowerCase()} · digest{" "}
                  <span style={{ fontFamily: "var(--font-mono)" }}>{event.eventDigest.slice(0, 12)}</span>
                </Text>
              </Box>
            ))}
          </Stack>
        )}
      </Card>
    </Stack>
  );
}
