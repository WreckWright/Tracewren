"use client";

import React from "react";
import {
  Badge,
  Box,
  Button,
  Grid,
  Group,
  Paper,
  Stack,
  Text,
} from "@mantine/core";
import { Membership, ProgramItem, ReportItem, TriageMemberItem, formatRole } from "../types";
import { ArrowRightIcon } from "../icons";
import { OverviewStatCards } from "./OverviewStatCards";
import { StorageQuotaPanel } from "../quota/StorageQuotaPanel";

interface GovernanceOverviewViewProps {
  activeOrg?: Membership;
  programsList: ProgramItem[];
  reportsList?: ReportItem[];
  triageMembers?: TriageMemberItem[];
  setCreateProgOpen: (open: boolean) => void;
  setInviteMemberOpen: (open: boolean) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setViewMode: (mode: any) => void;
  onSelectProgramReports?: (programSlug: string) => void;
  onInspectReport?: (reportId: string) => void;
}

export const GovernanceOverviewView: React.FC<GovernanceOverviewViewProps> = ({
  activeOrg,
  programsList,
  reportsList = [],
  triageMembers = [],
  setCreateProgOpen,
  setInviteMemberOpen,
  setViewMode,
  onSelectProgramReports,
  onInspectReport,
}) => {
  const totalDefenders =
    triageMembers?.length ||
    programsList.reduce((acc, p) => acc + (p.defendersCount || 0), 0) ||
    1;
  const totalReportsCount =
    reportsList.length > 0
      ? reportsList.length
      : programsList.reduce((acc, p) => acc + (p.activeReportsCount || 0), 0);

  const openReportsCount = reportsList.filter(
    (r) => r.status !== "Resolved",
  ).length;
  const retestCount = reportsList.filter(
    (r) => r.status === "Retest pending",
  ).length;
  const criticalHighCount = reportsList.filter(
    (r) => r.severity === "Critical" || r.severity === "High",
  ).length;

  const recentReports = reportsList.slice(0, 6);

  const getScopeCount = (slug: string, activeCount?: number) => {
    const fromList = reportsList?.filter((r) => r.programSlug === slug).length || 0;
    return Math.max(fromList, activeCount || 0);
  };

  return (
    <Box px={{ base: "md", md: 32 }} py={{ base: "md", md: 28 }}>
      <Stack gap="lg">
        {/* Executive Header */}
        <Group justify="space-between" align="flex-end" wrap="wrap" gap="md">
          <Box>
            <Group gap="xs" align="center" mb={4}>
              <Text
                component="h1"
                style={{
                  fontFamily: "var(--font-heading)",
                  fontWeight: 800,
                  color: "var(--text-primary)",
                  margin: 0,
                }}
              >
                {activeOrg?.organizationName || "Workspace Overview"}
              </Text>
              <Badge
                variant="light"
                size="sm"
                styles={{
                  root: {
                    backgroundColor: "rgba(161, 206, 197, 0.34)",
                    color: "var(--color-primary)",
                  },
                }}
              >
                {formatRole(activeOrg?.role)}
              </Badge>
            </Group>
            <Text size="sm" c="dimmed" style={{ maxWidth: 640 }}>
              Real-time triage queue, disclosure scopes, and cryptographic perimeter status.
            </Text>
          </Box>

          <Group gap="xs">
            <Button
              variant="default"
              size="sm"
              onClick={() => setInviteMemberOpen(true)}
            >
              + Invite Defender
            </Button>
            <Button
              size="sm"
              style={{ backgroundColor: "var(--color-primary)", color: "#FFFFFF" }}
              onClick={() => setViewMode("reports")}
              rightSection={<ArrowRightIcon size={14} color="#FFFFFF" />}
            >
              Reports Queue ({totalReportsCount})
            </Button>
          </Group>
        </Group>

        {/* Executive KPI Stats Grid */}
        <OverviewStatCards
          openReportsCount={openReportsCount}
          totalReportsCount={totalReportsCount}
          retestCount={retestCount}
          criticalHighCount={criticalHighCount}
          programsCount={programsList.length}
          totalDefenders={totalDefenders}
          onNavigate={(view) => setViewMode(view)}
        />

        {/* FR-8.4 storage usage, quota warnings and the owner's emergency reserve grant */}
        {activeOrg?.organizationId && <StorageQuotaPanel orgId={activeOrg.organizationId} role={activeOrg.role} />}

        {/* Two-Column Dashboard Body: Recent Reports (Left) + Programs & Perimeter (Right) */}
        <Grid gap="md" align="flex-start">
          {/* Left: Recent Vulnerability Reports */}
          <Grid.Col span={{ base: 12, lg: 7 }}>
            <Paper
              radius="md"
              style={{
                backgroundColor: "var(--surface-card)",
                border: "1px solid var(--border-contrast)",
                overflow: "hidden",
              }}
            >
              <Group
                justify="space-between"
                align="center"
                px="md"
                py="sm"
                style={{
                  borderBottom: "1px solid var(--border-subtle)",
                  backgroundColor: "var(--surface-subtle)",
                }}
              >
                <Text size="sm" fw={700} style={{ color: "var(--text-primary)" }}>
                  Recent Vulnerability Reports
                </Text>
                <Button
                  variant="subtle"
                  size="xs"
                  color="teal"
                  onClick={() => setViewMode("reports")}
                  rightSection={<ArrowRightIcon size={12} />}
                >
                  View all
                </Button>
              </Group>

              {recentReports.length === 0 ? (
                <Box p="xl" style={{ textAlign: "center" }}>
                  <Text size="sm" fw={600} style={{ color: "var(--text-secondary)" }}>
                    No vulnerability reports submitted yet
                  </Text>
                  <Text size="xs" c="dimmed" mt={4}>
                    Incoming researcher reports and internal intakes will appear here.
                  </Text>
                </Box>
              ) : (
                <Box>
                  {recentReports.map((r, idx) => {
                    const isLast = idx === recentReports.length - 1;
                    return (
                      <button
                        key={(r as ReportItem & { uuid?: string }).uuid || r.id}
                        type="button"
                        onClick={() => {
                          if (onInspectReport) {
                            onInspectReport(r.id);
                          } else {
                            setViewMode("reports");
                          }
                        }}
                        style={{
                          width: "100%",
                          display: "block",
                          textAlign: "left",
                          padding: "12px 16px",
                          background: "transparent",
                          border: "none",
                          borderBottom: isLast ? "none" : "1px solid var(--border-subtle)",
                          cursor: "pointer",
                        }}
                      >
                        <Group justify="space-between" align="center" wrap="nowrap" gap="sm">
                          <Box style={{ flex: 1, minWidth: 0 }}>
                            <Group gap={8} align="center" wrap="nowrap">
                              <Text
                                size="xs"
                                fw={700}
                                ff="monospace"
                                style={{ color: "var(--color-primary)", flexShrink: 0 }}
                              >
                                {r.reportId || r.id}
                              </Text>
                              <Text
                                size="sm"
                                fw={600}
                                truncate
                                style={{ color: "var(--text-primary)" }}
                              >
                                {r.title}
                              </Text>
                            </Group>
                            <Text size="xs" c="dimmed" truncate mt={2}>
                              {r.programSlug} · {r.reporter || "Anonymous Researcher"}
                            </Text>
                          </Box>

                          <Group gap={6} wrap="nowrap" style={{ flexShrink: 0 }}>
                            <Badge
                              size="xs"
                              variant="filled"
                              styles={{
                                root: {
                                  backgroundColor:
                                    r.severity === "Critical"
                                      ? "var(--accent-terracotta)"
                                      : r.severity === "High"
                                      ? "var(--accent-coral)"
                                      : r.severity === "Medium"
                                      ? "var(--accent-apricot)"
                                      : "var(--accent-sage)",
                                  color: r.severity === "Medium" || r.severity === "High" ? "var(--severity-on-warm-text)" : "#FFFFFF",
                                },
                              }}
                            >
                              {r.severity} {r.cvss.toFixed(1)}
                            </Badge>
                            <Badge
                              size="xs"
                              variant="light"
                              visibleFrom="sm"
                              styles={{
                                root: {
                                  backgroundColor:
                                    r.status === "Retest pending"
                                      ? "rgba(250, 195, 144, 0.34)"
                                      : r.status === "Resolved"
                                      ? "rgba(144, 171, 134, 0.28)"
                                      : "rgba(161, 206, 197, 0.34)",
                                  color:
                                    r.status === "Retest pending"
                                      ? "var(--accent-terracotta)"
                                      : "var(--color-primary)",
                                },
                              }}
                            >
                              {r.status}
                            </Badge>
                          </Group>
                        </Group>
                      </button>
                    );
                  })}
                </Box>
              )}
            </Paper>
          </Grid.Col>

          {/* Right: Disclosure Programs & Perimeter Status */}
          <Grid.Col span={{ base: 12, lg: 5 }}>
            <Paper
              radius="md"
              style={{
                backgroundColor: "var(--surface-card)",
                border: "1px solid var(--border-contrast)",
                overflow: "hidden",
              }}
            >
              <Group
                justify="space-between"
                align="center"
                px="md"
                py="sm"
                style={{
                  borderBottom: "1px solid var(--border-subtle)",
                  backgroundColor: "var(--surface-subtle)",
                }}
              >
                <Text size="sm" fw={700} style={{ color: "var(--text-primary)" }}>
                  Disclosure Programs ({programsList.length})
                </Text>
                <Button
                  variant="subtle"
                  size="xs"
                  color="teal"
                  onClick={() => setCreateProgOpen(true)}
                >
                  + New Scope
                </Button>
              </Group>

              {programsList.length === 0 ? (
                <Box p="xl" style={{ textAlign: "center" }}>
                  <Text size="sm" c="dimmed">
                    No disclosure scopes created yet.
                  </Text>
                </Box>
              ) : (
                <Box>
                  {programsList.map((p, idx) => {
                    const isLast = idx === programsList.length - 1;
                    const count = getScopeCount(p.slug, p.activeReportsCount);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          if (onSelectProgramReports) {
                            onSelectProgramReports(p.slug);
                          } else {
                            setViewMode("reports");
                          }
                        }}
                        style={{
                          width: "100%",
                          display: "block",
                          textAlign: "left",
                          padding: "12px 16px",
                          background: "transparent",
                          border: "none",
                          borderBottom: isLast ? "none" : "1px solid var(--border-subtle)",
                          cursor: "pointer",
                        }}
                      >
                        <Group justify="space-between" align="center" wrap="nowrap" gap="sm">
                          <Box style={{ flex: 1, minWidth: 0 }}>
                            <Text size="sm" fw={600} truncate style={{ color: "var(--text-primary)" }}>
                              {p.name}
                            </Text>
                            <Text size="xs" c="dimmed" truncate>
                              /{p.slug} · {p.inScope.slice(0, 2).join(", ") || "Configured scope"}
                            </Text>
                          </Box>

                          <Group gap={8} wrap="nowrap" style={{ flexShrink: 0 }}>
                            <Badge
                              size="xs"
                              variant="light"
                              styles={{
                                root: {
                                  backgroundColor:
                                    p.visibility === "PUBLIC"
                                      ? "rgba(74, 157, 147, 0.16)"
                                      : "var(--accent-slate-bg)",
                                  color:
                                    p.visibility === "PUBLIC"
                                      ? "var(--color-primary)"
                                      : "var(--accent-slate-text)",
                                },
                              }}
                            >
                              {p.visibility}
                            </Badge>
                            <Text size="xs" fw={700} style={{ color: "var(--text-secondary)" }}>
                              {count}
                            </Text>
                          </Group>
                        </Group>
                      </button>
                    );
                  })}
                </Box>
              )}

              {/* Compact Perimeter Status Footer */}
              <Group
                justify="space-between"
                align="center"
                px="md"
                py={10}
                style={{
                  borderTop: "1px solid var(--border-subtle)",
                  backgroundColor: "var(--surface-subtle)",
                }}
              >
                <Text size="xs" c="dimmed">
                  Security.txt Hosted · Vault Active
                </Text>
                <Text size="xs" fw={600} style={{ color: "var(--accent-teal-text)" }}>
                  1.42 / 20.0 MiB
                </Text>
              </Group>
            </Paper>
          </Grid.Col>
        </Grid>
      </Stack>
    </Box>
  );
};
