"use client";

import React, { useMemo, useState } from "react";
import {
  ActionIcon,
  Avatar,
  Box,
  Button,
  Divider,
  Grid,
  Group,
  Paper,
  ScrollArea,
  SegmentedControl,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { LockIcon, SendIcon, TrashIcon } from "../icons";
import { DiscussionMessageItem, ProgramItem, ReportItem } from "../types";
import { ProgramBubbleSelector } from "./ProgramBubbleSelector";

export interface DiscussionsDirectoryViewProps {
  discussions: DiscussionMessageItem[];
  discussionLane: "RESEARCHER_ORG" | "REVIEWER_INTERNAL";
  onDiscussionLaneChange: (lane: "RESEARCHER_ORG" | "REVIEWER_INTERNAL") => void;
  threadLocked: boolean;
  onToggleThreadLocked: () => void;
  newDiscussionText: string;
  onNewDiscussionTextChange: (text: string) => void;
  onPostDiscussionMessage: () => void;
  onDeleteDiscussion: (id: string) => void;
  programsList?: ProgramItem[];
  reportsList?: ReportItem[];
  currentReportId?: string;
  onSelectReportId?: (id: string) => void;
  currentUserName?: string;
}

type MessageWithUuid = DiscussionMessageItem & { reportUuid?: string };
type ReportWithUuid = ReportItem & { uuid?: string };

/**
 * Strictly matches a discussion message to a single report record so threads
 * never bleed across programs or reports.
 */
function doesMessageBelongToReport(
  msg: MessageWithUuid,
  report: ReportWithUuid | undefined,
): boolean {
  if (!report) return false;
  if (report.uuid && msg.reportUuid) {
    return msg.reportUuid === report.uuid;
  }
  return (
    msg.reportId === report.id ||
    (Boolean(report.reportId) && msg.reportId === report.reportId) ||
    (Boolean(report.uuid) && msg.reportId === report.uuid)
  );
}

export function DiscussionsDirectoryView({
  discussions,
  discussionLane,
  onDiscussionLaneChange,
  threadLocked,
  onToggleThreadLocked,
  newDiscussionText,
  onNewDiscussionTextChange,
  onPostDiscussionMessage,
  onDeleteDiscussion,
  programsList = [],
  reportsList = [],
  currentReportId = "",
  onSelectReportId,
  currentUserName = "Workspace member",
}: DiscussionsDirectoryViewProps) {
  const [selectedProgramSlug, setSelectedProgramSlug] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const filteredReports = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return reportsList.filter((r) => {
      const matchesProg =
        selectedProgramSlug === "all" || r.programSlug === selectedProgramSlug;
      if (!matchesProg) return false;
      if (!query) return true;
      return (
        r.id.toLowerCase().includes(query) ||
        (r.reportId || "").toLowerCase().includes(query) ||
        r.title.toLowerCase().includes(query) ||
        (r.programSlug || "").toLowerCase().includes(query)
      );
    });
  }, [reportsList, selectedProgramSlug, searchQuery]);

  // Active report is strictly resolved inside the currently visible program scope
  const matchedActiveReport = useMemo(() => {
    const reportsInProgram =
      selectedProgramSlug === "all"
        ? reportsList
        : reportsList.filter((r) => r.programSlug === selectedProgramSlug);
    if (reportsInProgram.length === 0) return undefined;
    return (
      reportsInProgram.find(
        (r) => r.id === currentReportId || r.reportId === currentReportId,
      ) || reportsInProgram[0]
    );
  }, [reportsList, selectedProgramSlug, currentReportId]);

  const activeReportId = matchedActiveReport?.id || "";

  const handleProgramChange = (newSlug: string | null) => {
    const slug = newSlug || "all";
    setSelectedProgramSlug(slug);
    const reportsInProg =
      slug === "all"
        ? reportsList
        : reportsList.filter((r) => r.programSlug === slug);
    const nextId = reportsInProg[0]?.id || "";
    if (onSelectReportId) {
      onSelectReportId(nextId);
    }
  };

  const handleSelectReport = (reportId: string) => {
    if (onSelectReportId) {
      onSelectReportId(reportId);
    }
  };

  const reportScopedMessages = useMemo(() => {
    if (!matchedActiveReport) return [];
    return discussions.filter((d) =>
      doesMessageBelongToReport(
        d as MessageWithUuid,
        matchedActiveReport as ReportWithUuid,
      ),
    );
  }, [discussions, matchedActiveReport]);

  const researcherCount = reportScopedMessages.filter(
    (m) => m.lane === "RESEARCHER_ORG",
  ).length;
  const internalCount = reportScopedMessages.filter(
    (m) => m.lane === "REVIEWER_INTERNAL",
  ).length;

  const activeMessages = reportScopedMessages.filter(
    (m) => m.lane === discussionLane,
  );

  const activeProgram = programsList.find(
    (p) => p.slug === matchedActiveReport?.programSlug,
  );

  return (
    <Box px={{ base: "md", md: 32 }} py={{ base: "md", md: 28 }}>
      <Stack gap="lg">
        {/* Page Header + Program Bubble Filter */}
        <Stack gap="sm">
          <Box>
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
              Dual-Lane Report Discussions
            </Text>
            <Text size="sm" c="dimmed" mt={4}>
              Pick a program bubble below, then select any report thread to inspect or post in its isolated researcher and internal defender channels.
            </Text>
          </Box>

          <ProgramBubbleSelector
            programsList={programsList}
            reportsList={reportsList}
            selectedProgramSlug={selectedProgramSlug}
            onSelectProgram={handleProgramChange}
          />
        </Stack>

        {/* Two-Pane Split Inbox + Thread Conversation */}
        <Grid gap="md" align="flex-start">
          {/* LEFT PANE: Program Filter & Report Thread List */}
          <Grid.Col span={{ base: 12, md: 4 }}>
            <Paper
            p="md"
            radius="md"
            style={{
              backgroundColor: "var(--surface-card)",
              border: "1px solid var(--border-contrast)",
              maxWidth: "100%",
            }}
          >
            <Stack gap="sm">
              <Group justify="space-between" align="center">
                <Text
                  size="xs"
                  fw={700}
                  c="dimmed"
                  style={{ textTransform: "uppercase", letterSpacing: "0.06em" }}
                >
                  Report Threads ({filteredReports.length})
                </Text>
              </Group>

              <TextInput
                size="xs"
                placeholder="Search by ID or report title..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.currentTarget.value)}
              />

              <Divider style={{ borderColor: "var(--border-subtle)" }} />

              {filteredReports.length === 0 ? (
                <Box py="lg" style={{ textAlign: "center" }}>
                  <Text size="sm" fw={600} style={{ color: "var(--text-secondary)" }}>
                    No reports in this scope
                  </Text>
                  <Text size="xs" c="dimmed" mt={4}>
                    Switch program scope or clear your search filter.
                  </Text>
                </Box>
              ) : (
                <ScrollArea.Autosize mah={520} offsetScrollbars>
                  <Stack gap={6}>
                    {filteredReports.map((r) => {
                      const isSelected = r.id === activeReportId;
                      const msgCount = discussions.filter((d) =>
                        doesMessageBelongToReport(
                          d as MessageWithUuid,
                          r as ReportWithUuid,
                        ),
                      ).length;

                      return (
                        <button
                          key={(r as ReportWithUuid).uuid || r.id}
                          type="button"
                          onClick={() => handleSelectReport(r.id)}
                          style={{
                            width: "100%",
                            textAlign: "left",
                            padding: "10px 12px",
                            borderRadius: "8px",
                            cursor: "pointer",
                            backgroundColor: isSelected
                              ? "var(--sidebar-active-bg)"
                              : "var(--surface-subtle)",
                            border: isSelected
                              ? "1px solid var(--color-primary)"
                              : "1px solid var(--border-subtle)",
                            borderLeft: isSelected
                              ? "4px solid var(--color-primary)"
                              : "1px solid var(--border-subtle)",
                            transition: "background-color 140ms ease, border-color 140ms ease",
                          }}
                        >
                          <Group justify="space-between" align="center" gap="xs" mb={4}>
                            <Group gap={6} align="center">
                              <Text
                                size="xs"
                                fw={700}
                                ff="monospace"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {r.reportId || r.id}
                              </Text>
                              <Text size="11px" c="dimmed">
                                · {r.programSlug}
                              </Text>
                            </Group>
                            <Text size="11px" fw={600} c="dimmed">
                              {msgCount} {msgCount === 1 ? "msg" : "msgs"}
                            </Text>
                          </Group>

                          <Text
                            size="xs"
                            fw={isSelected ? 700 : 600}
                            lineClamp={2}
                            style={{ color: "var(--text-primary)", lineHeight: 1.35 }}
                          >
                            {r.title}
                          </Text>

                          <Group justify="space-between" align="center" mt={6}>
                            <Text size="11px" c="dimmed">
                              {r.severity} ({r.cvss.toFixed(1)})
                            </Text>
                            <Text size="11px" c="dimmed">
                              {r.status}
                            </Text>
                          </Group>
                        </button>
                      );
                    })}
                  </Stack>
                </ScrollArea.Autosize>
              )}
            </Stack>
            </Paper>
          </Grid.Col>

          {/* RIGHT PANE: Isolated Report Thread & Composer */}
          <Grid.Col span={{ base: 12, md: 8 }}>
            <Paper
              p="lg"
              radius="md"
              style={{
                backgroundColor: "var(--surface-card)",
                border: "1px solid var(--border-contrast)",
              }}
            >
            {!matchedActiveReport ? (
              <Box py="xl" style={{ textAlign: "center" }}>
                <Text size="md" fw={700} style={{ color: "var(--text-primary)" }}>
                  No Report Thread Selected
                </Text>
                <Text size="sm" c="dimmed" mt={6}>
                  This program has no vulnerability reports yet. Switch program scope on the left or ingest a report first.
                </Text>
              </Box>
            ) : (
              <Stack gap="md">
                {/* Active Thread Header */}
                <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
                  <Box style={{ flex: 1, minWidth: 220 }}>
                    <Group gap="xs" align="center" mb={4}>
                      <Text
                        size="xs"
                        fw={700}
                        ff="monospace"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {matchedActiveReport.reportId || matchedActiveReport.id}
                      </Text>
                      <Text size="xs" c="dimmed">
                        · {activeProgram?.name || matchedActiveReport.programSlug}
                      </Text>
                      <Text size="xs" c="dimmed">
                        · Reporter: {matchedActiveReport.reporter || "Anonymous Researcher"}
                      </Text>
                    </Group>
                    <Text
                      size="md"
                      fw={700}
                      style={{ color: "var(--text-primary)", lineHeight: 1.3 }}
                    >
                      {matchedActiveReport.title}
                    </Text>
                  </Box>

                  <Button
                    size="xs"
                    variant="default"
                    onClick={onToggleThreadLocked}
                    leftSection={<LockIcon size={13} />}
                  >
                    {threadLocked ? "Reopen Thread" : "Lock Thread"}
                  </Button>
                </Group>

                {/* Dual-Lane Channel Switcher */}
                <Group justify="space-between" align="center" wrap="wrap" gap="xs">
                  <SegmentedControl
                    value={discussionLane}
                    onChange={(v) =>
                      onDiscussionLaneChange(
                        v as "RESEARCHER_ORG" | "REVIEWER_INTERNAL",
                      )
                    }
                    data={[
                      {
                        label: `Researcher Coordination (${researcherCount})`,
                        value: "RESEARCHER_ORG",
                      },
                      {
                        label: `Internal Notes (${internalCount})`,
                        value: "REVIEWER_INTERNAL",
                      },
                    ]}
                    color="teal"
                    size="xs"
                  />
                  <Text size="xs" c="dimmed">
                    Isolated to {matchedActiveReport.reportId || matchedActiveReport.id}
                  </Text>
                </Group>

                <Divider style={{ borderColor: "var(--border-subtle)" }} />

                {/* Message Feed */}
                {activeMessages.length === 0 ? (
                  <Box py="xl" style={{ textAlign: "center" }}>
                    <Text size="sm" fw={600} style={{ color: "var(--text-secondary)" }}>
                      No messages in this channel for {matchedActiveReport.reportId || matchedActiveReport.id}
                    </Text>
                    <Text size="xs" c="dimmed" mt={4}>
                      {discussionLane === "RESEARCHER_ORG"
                        ? "Start the coordination thread with the researcher."
                        : "Post an internal deliberation note visible only to verified defenders."}
                    </Text>
                  </Box>
                ) : (
                  <ScrollArea.Autosize mah={400} offsetScrollbars>
                    <Stack gap="sm">
                      {activeMessages.map((msg) => {
                        const isInternal = msg.lane === "REVIEWER_INTERNAL";
                        const isAuthor = msg.senderName === currentUserName;
                        return (
                          <Paper
                            key={msg.id}
                            p="md"
                            radius="sm"
                            style={{
                              backgroundColor: isInternal
                                ? "var(--surface-subtle)"
                                : "var(--canvas-bg)",
                              border: "1px solid var(--border-subtle)",
                              borderLeft: isInternal
                                ? "3px solid var(--color-primary)"
                                : "3px solid var(--border-contrast)",
                            }}
                          >
                            <Group justify="space-between" align="center" mb={6}>
                              <Group gap="xs" align="center">
                                <Avatar size={24} radius="xl" color="teal">
                                  {msg.senderName.slice(0, 2).toUpperCase()}
                                </Avatar>
                                <Text
                                  size="xs"
                                  fw={700}
                                  style={{ color: "var(--text-primary)" }}
                                >
                                  {msg.senderName}
                                </Text>
                                <Text size="xs" c="dimmed">
                                  · {msg.senderRole}
                                </Text>
                              </Group>

                              <Group gap="xs" align="center">
                                <Text size="11px" c="dimmed">
                                  {msg.createdAt}
                                </Text>
                                {isAuthor && (
                                  <ActionIcon
                                    variant="subtle"
                                    size="xs"
                                    color="gray"
                                    title="Delete your message"
                                    onClick={() => onDeleteDiscussion(msg.id)}
                                  >
                                    <TrashIcon size={12} />
                                  </ActionIcon>
                                )}
                              </Group>
                            </Group>

                            <Text
                              size="sm"
                              style={{
                                color: "var(--text-secondary)",
                                lineHeight: 1.5,
                                whiteSpace: "pre-wrap",
                              }}
                            >
                              {msg.content}
                            </Text>
                          </Paper>
                        );
                      })}
                    </Stack>
                  </ScrollArea.Autosize>
                )}

                <Divider style={{ borderColor: "var(--border-subtle)" }} />

                {/* Message Composer */}
                <Stack gap="xs">
                  <Textarea
                    placeholder={
                      threadLocked
                        ? "Thread locked by administrator."
                        : discussionLane === "RESEARCHER_ORG"
                        ? `Reply to researcher on ${matchedActiveReport.reportId || matchedActiveReport.id}...`
                        : `Post internal defender note on ${matchedActiveReport.reportId || matchedActiveReport.id}...`
                    }
                    value={newDiscussionText}
                    onChange={(e) =>
                      onNewDiscussionTextChange(e.currentTarget.value)
                    }
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                        e.preventDefault();
                        if (!threadLocked && newDiscussionText.trim()) {
                          onPostDiscussionMessage();
                        }
                      }
                    }}
                    minRows={3}
                    maxRows={6}
                    disabled={threadLocked}
                    styles={{
                      input: {
                        backgroundColor: "var(--surface-subtle)",
                        borderColor: "var(--border-subtle)",
                        fontSize: "13px",
                      },
                    }}
                  />

                  <Group justify="space-between" align="center" wrap="wrap" gap="xs">
                    <Text size="xs" c="dimmed">
                      {discussionLane === "RESEARCHER_ORG"
                        ? "Visibility: Researcher + Program Team (Ctrl+Enter to send)"
                        : "Visibility: Internal Defenders Only (Ctrl+Enter to send)"}
                    </Text>

                    <Button
                      size="xs"
                      color="teal"
                      onClick={onPostDiscussionMessage}
                      disabled={threadLocked || !newDiscussionText.trim()}
                      leftSection={<SendIcon size={12} />}
                      styles={{
                        root: {
                          backgroundColor: "var(--color-primary)",
                          fontWeight: 600,
                        },
                      }}
                    >
                      Send Message
                    </Button>
                  </Group>
                </Stack>
              </Stack>
            )}
            </Paper>
          </Grid.Col>
        </Grid>
      </Stack>
    </Box>
  );
}
