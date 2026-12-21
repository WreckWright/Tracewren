"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Box, Group, Modal, Text, TextInput } from "@mantine/core";
import {
  DiscussionMessageItem,
  ProgramItem,
  ReportItem,
  TriageMemberItem,
  ViewMode,
} from "../types";

interface WorkspaceSearchModalProps {
  opened: boolean;
  onClose: () => void;
  reportsList: ReportItem[];
  programsList: ProgramItem[];
  discussions: DiscussionMessageItem[];
  triageMembers: TriageMemberItem[];
  onNavigateView: (mode: ViewMode) => void;
  onSelectReport: (reportId: string, targetView?: ViewMode) => void;
  onSelectProgram: (slug: string) => void;
}

type SearchTab = "all" | "reports" | "programs" | "discussions" | "team";
type ItemKind = "reports" | "programs" | "discussions" | "team";

interface SearchHit {
  id: string;
  kind: ItemKind;
  title: string;
  subtitle: string;
  pill?: string;
  onSelect: () => void;
}

function matchesAllTokens(haystack: string, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const lower = haystack.toLowerCase();
  return tokens.every((t) => lower.includes(t));
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const clean = query.trim();
  if (!clean) return <>{text}</>;
  const firstToken = clean.split(/\s+/)[0];
  if (!firstToken) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(firstToken.toLowerCase());
  if (idx === -1) return <>{text}</>;

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + firstToken.length);
  const after = text.slice(idx + firstToken.length);
  return (
    <>
      {before}
      <Box
        component="mark"
        style={{
          backgroundColor: "rgba(245, 158, 11, 0.25)",
          color: "inherit",
          borderRadius: 3,
          padding: "0 2px",
        }}
      >
        {match}
      </Box>
      {after}
    </>
  );
}

function ItemTile({ kind, label }: { kind: ItemKind; label: string }) {
  if (kind === "team") {
    return (
      <Box
        style={{
          width: 34,
          height: 34,
          borderRadius: 8,
          flexShrink: 0,
          backgroundColor: "var(--surface-subtle)",
          border: "1px solid var(--border-subtle)",
          color: "var(--text-primary)",
          fontSize: "12px",
          fontWeight: 700,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {label.slice(0, 2).toUpperCase()}
      </Box>
    );
  }

  return (
    <Box
      style={{
        width: 34,
        height: 34,
        borderRadius: 8,
        flexShrink: 0,
        backgroundColor: "var(--surface-subtle)",
        border: "1px solid var(--border-subtle)",
        color: "var(--text-secondary)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {kind === "reports" && (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
        </svg>
      )}
      {kind === "programs" && (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
        </svg>
      )}
      {kind === "discussions" && (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      )}
    </Box>
  );
}

export function WorkspaceSearchModal({
  opened,
  onClose,
  reportsList,
  programsList,
  discussions,
  triageMembers,
  onNavigateView,
  onSelectReport,
  onSelectProgram,
}: WorkspaceSearchModalProps) {
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<SearchTab>("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const itemRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (opened) {
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) {
          setQuery("");
          setActiveTab("all");
          setActiveIndex(0);
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [opened]);

  const allHits = useMemo(() => {
    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const reports: SearchHit[] = [];
    for (const r of reportsList) {
      const searchable = `${r.reportId || r.id} ${r.title} ${r.summary || ""} ${r.reporter || ""} ${r.programSlug || ""} ${r.severity} ${r.status}`;
      if (matchesAllTokens(searchable, tokens)) {
        reports.push({
          id: `rep-${r.id}`,
          kind: "reports",
          title: `${r.reportId || r.id} — ${r.title}`,
          subtitle: `in ${r.programSlug} · ${r.reporter || "Anonymous Researcher"} · ${r.status}`,
          pill: `${r.severity} ${r.cvss.toFixed(1)}`,
          onSelect: () => {
            onSelectReport(r.id, "report");
            onClose();
          },
        });
      }
    }

    const programs: SearchHit[] = [];
    for (const p of programsList) {
      const scopePreview = Array.isArray(p.inScope) ? p.inScope.join(", ") : "";
      const searchable = `${p.name} ${p.slug} ${scopePreview}`;
      if (matchesAllTokens(searchable, tokens)) {
        const count = reportsList.filter((r) => r.programSlug === p.slug).length;
        programs.push({
          id: `prog-${p.slug}`,
          kind: "programs",
          title: p.name,
          subtitle: scopePreview ? `in /${p.slug} · ${scopePreview}` : `in /${p.slug}`,
          pill: `${count} ${count === 1 ? "Report" : "Reports"}`,
          onSelect: () => {
            onSelectProgram(p.slug);
            onClose();
          },
        });
      }
    }

    const msgs: SearchHit[] = [];
    for (const d of [...discussions].reverse()) {
      const matchedReport = reportsList.find(
        (r) =>
          r.id === d.reportId ||
          r.reportId === d.reportId ||
          (r as ReportItem & { uuid?: string }).uuid === d.reportId,
      );
      const searchable = `${d.reportId} ${d.senderName} ${d.content} ${matchedReport?.title || d.reportTitle || ""}`;
      if (matchesAllTokens(searchable, tokens)) {
        const targetId = matchedReport?.id || d.reportId;
        msgs.push({
          id: `disc-${d.id}`,
          kind: "discussions",
          title: `${d.senderName} on ${matchedReport?.reportId || d.reportId}`,
          subtitle: d.content,
          pill: d.lane === "REVIEWER_INTERNAL" ? "Internal" : "Researcher",
          onSelect: () => {
            onSelectReport(targetId, "discussions");
            onClose();
          },
        });
      }
    }

    const team: SearchHit[] = [];
    for (const m of triageMembers) {
      const searchable = `${m.name} ${m.email} ${m.role}`;
      if (matchesAllTokens(searchable, tokens)) {
        team.push({
          id: `team-${m.id}`,
          kind: "team",
          title: m.name,
          subtitle: `${m.email} · ${m.role}`,
          onSelect: () => {
            onNavigateView("triage-members");
            onClose();
          },
        });
      }
    }

    return {
      reports,
      programs,
      discussions: msgs,
      team,
      all: [...reports, ...programs, ...msgs, ...team],
    };
  }, [
    query,
    reportsList,
    programsList,
    discussions,
    triageMembers,
    onNavigateView,
    onSelectReport,
    onSelectProgram,
    onClose,
  ]);

  const visibleHits = allHits[activeTab].slice(0, 25);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setActiveIndex(0);
    });
    return () => {
      cancelled = true;
    };
  }, [query, activeTab]);

  useEffect(() => {
    itemRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (visibleHits.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % visibleHits.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + visibleHits.length) % visibleHits.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      visibleHits[activeIndex]?.onSelect();
    }
  };

  const tabs: { key: SearchTab; label: string; count: number }[] = [
    { key: "all", label: "All", count: allHits.all.length },
    { key: "reports", label: "Reports", count: allHits.reports.length },
    { key: "programs", label: "Programs", count: allHits.programs.length },
    { key: "discussions", label: "Discussions", count: allHits.discussions.length },
    { key: "team", label: "Team", count: allHits.team.length },
  ];

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      withCloseButton={false}
      size="lg"
      radius="lg"
      padding={0}
      styles={{
        content: {
          backgroundColor: "var(--surface-card)",
          border: "1px solid var(--border-contrast)",
          overflow: "hidden",
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.18)",
        },
      }}
    >
      {/* Top Search Input Row */}
      <Box px="md" pt="sm" pb={8}>
        <TextInput
          autoFocus
          size="md"
          variant="unstyled"
          placeholder="Search reports, programs, discussions, or team..."
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
          onKeyDown={handleKeyDown}
          leftSection={
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          }
          rightSectionWidth={56}
          rightSection={
            query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                style={{
                  background: "transparent",
                  border: "none",
                  padding: "4px 6px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                  textDecoration: "underline",
                  cursor: "pointer",
                }}
              >
                Clear
              </button>
            ) : (
              <Text size="11px" fw={600} c="dimmed" ff="monospace">
                ESC
              </Text>
            )
          }
          styles={{
            input: {
              color: "var(--text-primary)",
              fontSize: "15px",
              fontWeight: 500,
            },
          }}
        />
      </Box>

      {/* Horizontal Category Tabs with Active Underline */}
      <Box
        px="md"
        style={{
          borderBottom: "1px solid var(--border-subtle)",
          overflowX: "hidden",
        }}
      >
        <Group gap="md" wrap="wrap" align="center">
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "8px 2px 10px 2px",
                  background: "transparent",
                  border: "none",
                  borderBottom: isSelected
                    ? "2px solid var(--text-primary)"
                    : "2px solid transparent",
                  marginBottom: "-1px",
                  cursor: "pointer",
                  color: isSelected ? "var(--text-primary)" : "var(--text-muted)",
                  fontSize: "13px",
                  fontWeight: isSelected ? 700 : 500,
                  transition: "color 120ms ease",
                }}
              >
                <span>{tab.label}</span>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 600,
                    padding: "1px 6px",
                    borderRadius: 6,
                    backgroundColor: "var(--surface-subtle)",
                    color: isSelected ? "var(--text-primary)" : "var(--text-muted)",
                  }}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </Group>
      </Box>

      {/* Clean Divided Results List (Zero Horizontal Scroll) */}
      <Box
        style={{
          maxHeight: 380,
          overflowY: "auto",
          overflowX: "hidden",
        }}
      >
        {visibleHits.length === 0 ? (
          <Box py="xl" px="md" style={{ textAlign: "center" }}>
            <Text size="sm" fw={600} style={{ color: "var(--text-secondary)" }}>
              No matching {activeTab === "all" ? "items" : activeTab}
            </Text>
            <Text size="xs" c="dimmed" mt={4}>
              Try another search term or switch tabs above.
            </Text>
          </Box>
        ) : (
          visibleHits.map((hit, idx) => {
            const isActive = idx === activeIndex;
            const isLast = idx === visibleHits.length - 1;
            return (
              <button
                key={hit.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={hit.onSelect}
                style={{
                  width: "100%",
                  display: "block",
                  textAlign: "left",
                  padding: "11px 16px",
                  border: "none",
                  borderBottom: isLast ? "none" : "1px solid var(--border-subtle)",
                  backgroundColor: isActive ? "var(--surface-subtle)" : "transparent",
                  cursor: "pointer",
                  transition: "background-color 100ms ease",
                  overflow: "hidden",
                }}
              >
                <Group gap={12} align="center" wrap="nowrap" style={{ width: "100%", minWidth: 0 }}>
                  <ItemTile kind={hit.kind} label={hit.title} />

                  <Box style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
                    <Group gap={8} align="center" wrap="nowrap" style={{ minWidth: 0 }}>
                      <Text
                        size="sm"
                        fw={600}
                        truncate
                        style={{ color: "var(--text-primary)", minWidth: 0 }}
                      >
                        <HighlightMatch text={hit.title} query={query} />
                      </Text>
                      {hit.pill && (
                        <Text
                          size="11px"
                          fw={600}
                          style={{
                            flexShrink: 0,
                            padding: "1px 7px",
                            borderRadius: 6,
                            backgroundColor: "var(--surface-subtle)",
                            border: "1px solid var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {hit.pill}
                        </Text>
                      )}
                    </Group>

                    <Text size="xs" c="dimmed" truncate mt={2}>
                      {hit.subtitle}
                    </Text>
                  </Box>
                </Group>
              </button>
            );
          })
        )}
      </Box>
    </Modal>
  );
}
