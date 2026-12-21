"use client";

import { useCallback, useState } from "react";
import { Alert, Box, Button, Group, Stack, Text, Textarea } from "@mantine/core";
import type { ReportItem } from "../types";
import { CvssCalculatorWidget } from "../CvssCalculatorWidget";
import { orgRequest } from "@/lib/api-client";
import { encryptReportNote } from "@/lib/report-crypto";

export interface CvssAssessmentResult {
  reportUuid: string;
  vector: string;
  baseScore: number;
  severity: string;
}

export interface ReportCvssRescoreProps {
  report: ReportItem;
  organizationId: string | null;
  onRescored: (result: CvssAssessmentResult) => void;
}

/**
 * FR-4.4: defender rescoring. The server recalculates the score from the vector, appends an immutable
 * history row with the researcher-readable explanation, and audits the change.
 */
export function ReportCvssRescore({ report, organizationId, onRescored }: ReportCvssRescoreProps) {
  const [vector, setVector] = useState(report.cvssVector ?? "");
  const [explanation, setExplanation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const handleVector = useCallback((v: string) => setVector(v), []);

  const save = async (event: React.SyntheticEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!report.uuid || !organizationId || !report.programSlug) {
      setError("This report's encryption scope is unavailable.");
      return;
    }
    if (!explanation.trim()) {
      setError("Explain the score to the researcher before saving.");
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const encrypted = await encryptReportNote({
        reportId: report.uuid,
        organizationId,
        programSlug: report.programSlug,
        audience: "researcher",
        plaintext: explanation,
      });
      const result = await orgRequest<{ vector: string; baseScore: number; severity: string }>(
        organizationId,
        `/api/v1/reports/${encodeURIComponent(report.uuid)}/cvss`,
        { method: "POST", body: { vector, explanationCiphertext: encrypted.armored, seipdv2BodySha256: encrypted.seipdv2BodySha256 } },
        "The score could not be saved",
      );
      onRescored({ reportUuid: report.uuid, vector: result.vector, baseScore: result.baseScore, severity: result.severity });
      setSaved(`Saved: ${result.baseScore.toFixed(1)} (${result.severity.toLowerCase()}). The researcher can read your explanation.`);
      setExplanation("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The score could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap="md">
      <Box>
        <Text size="sm" fw={600} style={{ color: "var(--text-primary)" }}>
          Current score: {report.cvssScored === false ? "not scored yet" : `${report.cvss.toFixed(1)}`}
        </Text>
        {report.cvssVector && (
          <Text size="xs" c="dimmed" ff="monospace" style={{ wordBreak: "break-all" }}>
            {report.cvssVector}
          </Text>
        )}
      </Box>
      <CvssCalculatorWidget initialVector={report.cvssVector} onVectorChange={handleVector} />
      <form onSubmit={save} noValidate>
        <Stack gap="sm">
          <Textarea
            label="Explanation for the researcher"
            description="Required. Encrypted in your browser for the researcher and the program's defenders."
            minRows={3}
            maxLength={8000}
            value={explanation}
            onChange={(e) => setExplanation(e.currentTarget.value)}
            required
          />
          {error && (
            <Alert color="red" variant="light" role="alert">
              {error}
            </Alert>
          )}
          {saved && (
            <Alert color="teal" variant="light">
              {saved}
            </Alert>
          )}
          <Group>
            <Button type="submit" size="sm" loading={busy} color="teal" styles={{ root: { minHeight: "var(--target-min-height)" } }}>
              Save score
            </Button>
          </Group>
        </Stack>
      </form>
    </Stack>
  );
}
