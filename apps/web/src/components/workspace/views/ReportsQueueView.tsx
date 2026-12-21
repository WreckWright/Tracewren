import React from "react";
import {
  Alert,
  Badge,
  Box,
  Button,
  Group,
  Menu,
  Paper,
  Stack,
  Table,
  Text,
} from "@mantine/core";
import { SlaClockBadges } from "../report/SlaClockBadges";
import { ProgramItem, ReportItem, ViewMode } from "../types";
import { ArrowRightIcon, CheckIcon } from "../icons";

interface ReportsQueueViewProps {
  reportsList: ReportItem[];
  programsList?: ProgramItem[];
  selectedProgramSlug: string | null;
  onSelectProgramSlug: (slug: string | null) => void;
  reportFilter: string;
  setReportFilter: (filter: string) => void;
  intakeFeedback: string | null;
  setIntakeFeedback: (feedback: string | null) => void;
  setIntakeModalOpen: (open: boolean) => void;
  setSelectedReportId: (id: string) => void;
  setViewMode: (mode: ViewMode) => void;
  currentUserEmail?: string;
  currentUserName?: string;
}

export const ReportsQueueView: React.FC<ReportsQueueViewProps> = ({
  reportsList,
  programsList = [],
  selectedProgramSlug,
  onSelectProgramSlug,
  reportFilter,
  setReportFilter,
  intakeFeedback,
  setIntakeFeedback,
  setIntakeModalOpen,
  setSelectedReportId,
  setViewMode,
  currentUserEmail,
  currentUserName,
}) => {
  const activeProgram = programsList.find((p) => p.slug === selectedProgramSlug);

  const filteredReports = reportsList.filter((r) => {
    // 1. Program Scope Filter
    if (selectedProgramSlug && selectedProgramSlug !== "all" && r.programSlug !== selectedProgramSlug) {
      return false;
    }
    // 2. Status / Assignment Filter
    if (reportFilter === "assigned") {
      const email = currentUserEmail?.toLowerCase();
      const userPrefix = email ? email.split("@")[0] : null;
      const isAssigned =
        (email && r.assignedDefenderEmail?.toLowerCase() === email) ||
        (email && r.assignedDefender?.toLowerCase().includes(email)) ||
        (userPrefix && r.assignedDefender?.toLowerCase().includes(userPrefix)) ||
        (currentUserName && r.assignedDefender?.toLowerCase().includes(currentUserName.toLowerCase()));
      return isAssigned;
    }
    if (reportFilter === "retest") return r.status === "Retest pending";
    if (reportFilter === "resolved") return r.status === "Resolved";
    return true;
  });

  return (
    <Box px={{ base: "md", md: 32 }} py={{ base: "md", md: 28 }}>
      <Stack gap="xl">
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="md">
          <Box>
            <Group gap="xs" align="center" mb={4}>
              <Text
                component="h1"
                style={{
                  fontFamily: "var(--font-heading)",
                  fontSize: "1.75rem",
                  fontWeight: 800,
                  color: "var(--text-primary)",
                  margin: 0,
                }}
              >
                {activeProgram ? `${activeProgram.name} Reports` : "Vulnerability Reports & Submissions"}
              </Text>
              {activeProgram && (
                <Badge size="sm" variant="light" color="teal">
                  Scope: {activeProgram.slug}
                </Badge>
              )}
            </Group>
            <Text size="sm" c="dimmed">
              {activeProgram
                ? `Showing vulnerability disclosures specifically submitted for ${activeProgram.name} (${activeProgram.slug}).`
                : "Review and triage reports across all programs, assign designated defenders, and oversee retest verification."}
            </Text>
          </Box>

          <Group gap="xs" align="center" wrap="wrap">
            {programsList.length > 0 && (
              <Menu shadow="md" width={260} position="bottom-end">
                <Menu.Target>
                  <button
                    type="button"
                    style={{
                      height: 44,
                      minWidth: 210,
                      padding: "0 12px",
                      borderRadius: 8,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      backgroundColor: "var(--surface-card)",
                      border: "1px solid var(--border-contrast)",
                      color: "var(--text-primary)",
                      cursor: "pointer",
                      boxShadow: "var(--shadow-sm)",
                      transition: "border-color 140ms ease, background-color 140ms ease",
                    }}
                  >
                    <Group gap={8} align="center" wrap="nowrap" style={{ minWidth: 0 }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--accent-teal)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      </svg>
                      <Text size="sm" fw={600} truncate style={{ color: "var(--text-primary)" }}>
                        {activeProgram ? activeProgram.name : "All Programs"}
                      </Text>
                      <Text
                        size="11px"
                        fw={700}
                        style={{
                          padding: "1px 6px",
                          borderRadius: 6,
                          backgroundColor: "var(--surface-subtle)",
                          color: "var(--text-secondary)",
                          flexShrink: 0,
                        }}
                      >
                        {activeProgram
                          ? reportsList.filter((r) => r.programSlug === activeProgram.slug).length
                          : reportsList.length}
                      </Text>
                    </Group>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>
                </Menu.Target>

                <Menu.Dropdown>
                  <Menu.Label>Filter by Program Scope</Menu.Label>
                  <Menu.Item
                    onClick={() => onSelectProgramSlug(null)}
                    rightSection={!selectedProgramSlug || selectedProgramSlug === "all" ? <CheckIcon size={13} color="var(--color-primary)" /> : null}
                  >
                    <Group justify="space-between" align="center" wrap="nowrap" gap="xs">
                      <Text size="sm" fw={!selectedProgramSlug || selectedProgramSlug === "all" ? 700 : 500}>
                        All Programs
                      </Text>
                      <Text size="xs" c="dimmed" fw={600}>
                        {reportsList.length}
                      </Text>
                    </Group>
                  </Menu.Item>
                  <Menu.Divider />
                  {programsList.map((p) => {
                    const count = reportsList.filter((r) => r.programSlug === p.slug).length;
                    const isSelected = selectedProgramSlug === p.slug;
                    return (
                      <Menu.Item
                        key={p.slug}
                        onClick={() => onSelectProgramSlug(p.slug)}
                        rightSection={isSelected ? <CheckIcon size={13} color="var(--color-primary)" /> : null}
                      >
                        <Group justify="space-between" align="center" wrap="nowrap" gap="xs">
                          <Text size="sm" fw={isSelected ? 700 : 500} truncate>
                            {p.name}
                          </Text>
                          <Text size="xs" c="dimmed" fw={600}>
                            {count}
                          </Text>
                        </Group>
                      </Menu.Item>
                    );
                  })}
                </Menu.Dropdown>
              </Menu>
            )}

            <Button
              size="sm"
              color="teal"
              onClick={() => setIntakeModalOpen(true)}
              styles={{
                root: {
                  height: 44,
                  minHeight: 44,
                  boxSizing: "border-box",
                  backgroundColor: "var(--color-primary)",
                },
              }}
            >
              + Ingest Report (Phase 1 Intake)
            </Button>
            <Group gap={6} align="center">
              {[
                { key: "all", label: `All (${reportsList.length})` },
                { key: "assigned", label: "Assigned to Me" },
                { key: "retest", label: "Retest Pending" },
                { key: "resolved", label: "Resolved" },
              ].map((tab) => {
                const isActive = reportFilter === tab.key;
                return (
                  <Button
                    key={tab.key}
                    size="sm"
                    variant={isActive ? "filled" : "default"}
                    onClick={() => setReportFilter(tab.key)}
                    styles={{
                      root: {
                        height: 44,
                        minHeight: 44,
                        boxSizing: "border-box",
                        paddingLeft: 12,
                        paddingRight: 12,
                        fontSize: "13px",
                        fontWeight: isActive ? 600 : 500,
                        backgroundColor: isActive ? "var(--color-primary)" : "var(--surface-card)",
                        color: isActive ? "#FFFFFF" : "var(--text-secondary)",
                        border: isActive ? "1px solid var(--color-primary)" : "1px solid var(--border-contrast)",
                      },
                    }}
                  >
                    {tab.label}
                  </Button>
                );
              })}
            </Group>
          </Group>
        </Group>

        {activeProgram && (
          <Paper
            p="xs"
            radius="md"
            style={{
              backgroundColor: "var(--surface-subtle)",
              border: "1px solid var(--border-contrast)",
            }}
          >
            <Group justify="space-between" align="center" wrap="wrap" gap="xs">
              <Group gap="xs" align="center">
                <Badge size="xs" color="teal" variant="filled">
                  Active Scope
                </Badge>
                <Text size="xs" fw={700} style={{ color: "var(--text-primary)" }}>
                  {activeProgram.name}
                </Text>
                <Text size="11px" ff="monospace" c="dimmed">
                  ({activeProgram.slug})
                </Text>
                <Text size="11px" c="dimmed">
                  — Filtered to {filteredReports.length} {filteredReports.length === 1 ? "report" : "reports"}
                </Text>
              </Group>
              <Button
                size="compact-xs"
                variant="subtle"
                color="gray"
                onClick={() => onSelectProgramSlug(null)}
              >
                Clear Filter (View All Programs)
              </Button>
            </Group>
          </Paper>
        )}

        {intakeFeedback && (
          <Alert
            color="teal"
            variant="light"
            withCloseButton
            onClose={() => setIntakeFeedback(null)}
            title="Phase 1 Intake Protocol Success"
          >
            {intakeFeedback}
          </Alert>
        )}

        <Paper radius="md" style={{ backgroundColor: "var(--surface-card)", border: "1px solid var(--border-contrast)", overflow: "hidden" }}>
          <Table highlightOnHover verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead style={{ backgroundColor: "var(--surface-subtle)" }}>
              <Table.Tr>
                <Table.Th style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--text-muted)" }}>ID</Table.Th>
                <Table.Th style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--text-muted)" }}>Vulnerability Title</Table.Th>
                <Table.Th style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--text-muted)" }}>Program Scope</Table.Th>
                <Table.Th style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--text-muted)" }}>Severity</Table.Th>
                <Table.Th style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--text-muted)" }}>Status</Table.Th>
                <Table.Th style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--text-muted)" }}>Assigned Defender</Table.Th>
                <Table.Th style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--text-muted)", textAlign: "right" }}>Action</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredReports.map((r, idx) => (
                <Table.Tr
                  key={r.uuid || `${r.id}-${idx}`}
                  style={{ cursor: "pointer" }}
                  onClick={() => {
                    setSelectedReportId(r.id);
                    setViewMode("report");
                  }}
                >
                  <Table.Td>
                    <Text size="xs" fw={700} ff="monospace" style={{ color: "var(--text-primary)" }}>{r.id}</Text>
                  </Table.Td>
                  <Table.Td>
                    <Box style={{ maxWidth: 360 }}>
                      <Text size="xs" fw={600} truncate style={{ color: "var(--text-primary)" }}>{r.title}</Text>
                      <Text size="11px" c="dimmed">Reported by {r.reporter}{r.environment ? ` · deployed to ${r.environment}${r.version ? ` (${r.version})` : ""}` : ""}</Text>
                    </Box>
                  </Table.Td>
                  <Table.Td>
                    <Badge size="xs" variant="outline" color="gray">{r.programSlug}</Badge>
                  </Table.Td>
                  <Table.Td>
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
                      {r.severity} {r.cvss}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Badge
                      size="xs"
                      variant="light"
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
                    <Box mt="var(--space-1)">
                      <SlaClockBadges report={r} size="xs" />
                    </Box>
                  </Table.Td>
                  <Table.Td>
                    {(() => {
                      const email = currentUserEmail?.toLowerCase();
                      const userPrefix = email ? email.split("@")[0] : null;
                      const isAssignedToCaller =
                        (email && r.assignedDefenderEmail?.toLowerCase() === email) ||
                        (email && r.assignedDefender?.toLowerCase().includes(email)) ||
                        (userPrefix && r.assignedDefender?.toLowerCase().includes(userPrefix)) ||
                        (currentUserName && r.assignedDefender?.toLowerCase().includes(currentUserName.toLowerCase()));

                      return isAssignedToCaller ? (
                        <Badge
                          size="xs"
                          variant="filled"
                          styles={{
                            root: {
                              backgroundColor: "var(--accent-teal)",
                              color: "#FFFFFF",
                            },
                          }}
                        >
                          You ({r.assignedDefender})
                        </Badge>
                      ) : (
                        <Badge size="xs" variant="outline" color="gray">
                          {r.assignedDefender || "Unassigned"}
                        </Badge>
                      );
                    })()}
                  </Table.Td>
                  <Table.Td style={{ textAlign: "right" }}>
                    <Button
                      size="compact-xs"
                      variant="subtle"
                      color="teal"
                      rightSection={<ArrowRightIcon size={12} />}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedReportId(r.id);
                        setViewMode("report");
                      }}
                    >
                      Inspect
                    </Button>
                  </Table.Td>
                </Table.Tr>
              ))}

              {filteredReports.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={7} style={{ textAlign: "center", padding: "40px 20px" }}>
                    <Text size="sm" fw={600} style={{ color: "var(--text-primary)" }}>
                      No reports found for this program scope.
                    </Text>
                    <Text size="xs" c="dimmed" mt={4}>
                      {activeProgram
                        ? `No vulnerability reports have been submitted under ${activeProgram.name} yet.`
                        : "No reports match the selected filters."}
                    </Text>
                    <Group justify="center" gap="xs" mt="md">
                      {activeProgram && (
                        <Button
                          size="xs"
                          variant="outline"
                          color="gray"
                          onClick={() => onSelectProgramSlug(null)}
                        >
                          View All Programs
                        </Button>
                      )}
                      <Button
                        size="xs"
                        color="teal"
                        onClick={() => setIntakeModalOpen(true)}
                      >
                        Ingest Report for this Scope
                      </Button>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Paper>
      </Stack>
    </Box>
  );
};
