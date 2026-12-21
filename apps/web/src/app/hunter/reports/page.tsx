"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Alert,
  Badge,
  Box,
  Button,
  Container,
  Group,
  Paper,
  PasswordInput,
  Stack,
  Text,
  Textarea,
  Title,
} from "@mantine/core";
import { decryptArmoredOpenPgpText, isArmoredPgpMessage } from "@/lib/openpgp-v6";
import { SafeMarkdown } from "@/components/SafeMarkdown";

interface HunterReportItem {
  id: string;
  displayId: string | null;
  programSlug: string;
  programName: string;
  state: string;
  stateVersion: number;
  operationalLabel: string;
  cvssScore: number | null;
  titleCiphertext: string;
  encryptedPayload: string;
  createdAt: string;
}

export default function HunterReportsPage() {
  const [reports, setReports] = useState<HunterReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [privateKeyArmored, setPrivateKeyArmored] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [decryptedById, setDecryptedById] = useState<Record<string, { title: string; body: string }>>({});
  const [decryptingId, setDecryptingId] = useState<string | null>(null);
  const [decryptError, setDecryptError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/hunter/reports", {
        method: "GET",
        credentials: "include",
      });
      if (res.status === 401) {
        setError("Sign in with your researcher account to view your submitted reports.");
        setReports([]);
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message || `Unable to load your reports (HTTP ${res.status}).`);
      }
      const data = (await res.json()) as HunterReportItem[];
      setReports(Array.isArray(data) ? data : []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Unable to load your reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadReports();
    });
    return () => {
      cancelled = true;
    };
  }, [loadReports]);

  const handleDecryptReport = async (report: HunterReportItem) => {
    if (!privateKeyArmored.trim() || !passphrase) {
      setDecryptError("Enter your OpenPGP v6 private key and passphrase to decrypt this report locally.");
      return;
    }
    setDecryptingId(report.id);
    setDecryptError(null);
    try {
      const title = isArmoredPgpMessage(report.titleCiphertext)
        ? await decryptArmoredOpenPgpText({
            armoredMessage: report.titleCiphertext,
            privateKeyArmored,
            passphrase,
          })
        : report.titleCiphertext;
      const body = isArmoredPgpMessage(report.encryptedPayload)
        ? await decryptArmoredOpenPgpText({
            armoredMessage: report.encryptedPayload,
            privateKeyArmored,
            passphrase,
          })
        : report.encryptedPayload;
      setDecryptedById((prev) => ({ ...prev, [report.id]: { title, body } }));
    } catch (err: unknown) {
      setDecryptError(err instanceof Error ? err.message : "Could not decrypt report payload.");
    } finally {
      setDecryptingId(null);
    }
  };

  return (
    <Box py={40} px="md" style={{ minHeight: "100vh", background: "var(--canvas-bg)" }}>
      <Container size="md">
        <Stack gap="lg">
          <Group justify="space-between" align="center" wrap="wrap" gap="sm">
            <Box>
              <Text size="xs" fw={700} tt="uppercase" c="teal">
                BugBountyTracker · Registered Researcher Portal
              </Text>
              <Title order={2} mt={4}>
                My Submitted Reports
              </Title>
            </Box>
            <Group gap="xs" wrap="wrap">
              <Button component={Link} href="/programs" variant="outline" color="teal" size="xs" style={{ minHeight: "var(--target-min-height)" }}>
                Browse Programs
              </Button>
              <Button component={Link} href="/auth/login" variant="subtle" color="gray" size="xs" style={{ minHeight: "var(--target-min-height)" }}>
                Sign In
              </Button>
            </Group>
          </Group>

          {error && (
            <Alert color="red" variant="light" title="Unable to Load Reports" role="alert">
              {error}
            </Alert>
          )}
          {decryptError && (
            <Alert color="red" variant="light" title="Decryption Error" role="alert">
              {decryptError}
            </Alert>
          )}

          <Paper p="md" radius="md" withBorder>
            <Stack gap="sm">
              <Text size="sm" fw={600}>
                Local Decryption Key (Browser Memory Only)
              </Text>
              <Textarea
                label="Researcher OpenPGP v6 Private Key"
                placeholder="-----BEGIN PGP PRIVATE KEY BLOCK-----"
                minRows={2}
                value={privateKeyArmored}
                onChange={(e) => setPrivateKeyArmored(e.currentTarget.value)}
              />
              <PasswordInput
                label="Key Passphrase"
                placeholder="Enter the passphrase protecting your researcher key"
                value={passphrase}
                onChange={(e) => setPassphrase(e.currentTarget.value)}
              />
            </Stack>
          </Paper>

          {loading ? (
            <Text size="sm" c="dimmed">
              Loading your submitted reports...
            </Text>
          ) : reports.length === 0 ? (
            <Paper p="lg" radius="md" withBorder>
              <Stack gap="xs">
                <Text size="sm" fw={600}>
                  No reports submitted yet
                </Text>
                <Text size="xs" c="dimmed">
                  Choose a public security program to submit an end-to-end encrypted vulnerability report.
                </Text>
                <Group mt="xs">
                  <Button component={Link} href="/programs" color="teal" size="xs" style={{ minHeight: "var(--target-min-height)" }}>
                    Explore Public Programs
                  </Button>
                </Group>
              </Stack>
            </Paper>
          ) : (
            <Stack gap="md">
              {reports.map((report) => {
                const dec = decryptedById[report.id];
                return (
                  <Paper key={report.id} p="md" radius="md" withBorder data-testid={`hunter-report-${report.id}`}>
                    <Stack gap="xs">
                      <Group justify="space-between" align="center" wrap="wrap" gap="xs">
                        <Group gap="xs" wrap="wrap">
                          <Text size="sm" fw={700}>
                            {report.displayId || report.id.slice(0, 8)}
                          </Text>
                          <Badge color="teal" variant="light">
                            {report.state}
                          </Badge>
                          {report.cvssScore !== null && (
                            <Badge color="gray" variant="outline">
                              CVSS {report.cvssScore.toFixed(1)}
                            </Badge>
                          )}
                        </Group>
                        <Text size="xs" c="dimmed">
                          {report.programName} · {new Date(report.createdAt).toLocaleDateString()}
                        </Text>
                      </Group>

                      {dec ? (
                        <Stack gap="xs" mt="xs">
                          <Text size="sm" fw={600}>
                            {dec.title}
                          </Text>
                          <SafeMarkdown content={dec.body} />
                        </Stack>
                      ) : (
                        <Group justify="space-between" align="center" wrap="wrap" gap="xs" mt="xs">
                          <Text size="xs" c="dimmed">
                            Encrypted OpenPGP v6 payload ({report.operationalLabel})
                          </Text>
                          <Button
                            size="xs"
                            variant="outline"
                            color="teal"
                            loading={decryptingId === report.id}
                            onClick={() => void handleDecryptReport(report)}
                            style={{ minHeight: "var(--target-min-height)" }}
                          >
                            Decrypt Locally
                          </Button>
                        </Group>
                      )}
                    </Stack>
                  </Paper>
                );
              })}
            </Stack>
          )}
        </Stack>
      </Container>
    </Box>
  );
}
