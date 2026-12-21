"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActionIcon, Box, Group, Modal, Text } from "@mantine/core";
import {
  DiscussionMessageItem,
  ProgramItem,
  ReportItem,
  TriageMemberItem,
  ViewMode,
} from "./types";

interface WorkspaceSearchBarProps {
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

  return (
    <>
      {text.slice(0, idx)}
      <Box
        component="mark"
        style={{
          backgroundColor: "rgba(245, 158, 11, 0.25)",
          color: "inherit",
          borderRadius: 3,
          padding: "0 2px",
        }}
      >
        {text.slice(idx, idx + firstToken.length)}
      </Box>
      {text.slice(idx + firstToken.length)}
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

export function WorkspaceSearchBar({
  reportsList,
  programsList,
  discussions,
  triageMembers,
  onNavigateView,
  onSelectReport,
  onSelectProgram,
}: WorkspaceSearchBarProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [activeTab, setActiveTab] = useState<SearchTab>("all");
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (window.innerWidth < 992) {
          setMobileOpen((prev) => !prev);
        } else {
          setOpen(true);
          requestAnimationFrame(() => inputRef.current?.focus());
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const closeAll = React.useCallback(() => {
    setOpen(false);
    setMobileOpen(false);
  }, []);

  useEffect(() => {
    if (!open && !mobileOpen) {
      inputRef.current?.blur();
    }
  }, [open, mobileOpen]);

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
            closeAll();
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
            closeAll();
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
            closeAll();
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
            closeAll();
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
    closeAll,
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

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeAll();
      return;
    }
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

  const renderResultsPanel = () => (
    <>
      {/* Category Tabs */}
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
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setActiveTab(tab.key)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "10px 2px",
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

      {/* Results List */}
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
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={hit.onSelect}
                style={{
                  width: "100%",
                  display: "block",
                  textAlign: "left",
                  padding: "11px 16px",
                  border: "none",
                  borderBottom: isLast ? "none" : "1px solid var(--border-subtle)",
                  backgroundColor: isActive ? "var(--search-row-hover)" : "transparent",
                  cursor: "pointer",
                  transition: "background-color 110ms ease",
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
    </>
  );

  return (
    <>
      {/* Mobile Compact Trigger */}
      <ActionIcon
        variant="default"
        size={44}
        radius="md"
        hiddenFrom="md"
        onClick={() => setMobileOpen(true)}
        aria-label="Search workspace"
        style={{
          width: 44,
          height: 44,
          minHeight: 44,
          boxSizing: "border-box",
          border: "1px solid var(--border-contrast)",
          backgroundColor: "var(--surface-subtle)",
          color: "var(--text-primary)",
        }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      </ActionIcon>

      {/* Desktop Connected Search Bar + Anchored Results Dropdown */}
      <Box
        ref={containerRef}
        visibleFrom="md"
        style={{ position: "relative", minWidth: 300, width: 330 }}
      >
        <Box
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onClick={() => {
            setOpen(true);
            inputRef.current?.focus();
          }}
          style={{
            height: 46,
            minHeight: 46,
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "0 10px 0 12px",
            borderRadius: 8,
            backgroundColor: open || hovered
              ? "var(--search-input-bg-active)"
              : "var(--search-input-bg)",
            backdropFilter: "blur(16px) saturate(160%)",
            WebkitBackdropFilter: "blur(16px) saturate(160%)",
            border: open
              ? "1px solid var(--accent-slate)"
              : hovered
              ? "1px solid var(--accent-slate-border)"
              : "1px solid var(--border-contrast)",
            boxShadow: open ? "0 0 0 3px var(--accent-slate-bg)" : "none",
            cursor: "text",
            transition: "border-color 140ms ease, background-color 140ms ease, box-shadow 140ms ease",
          }}
        >
          <Box
            style={{
              display: "flex",
              alignItems: "center",
              color: open ? "var(--text-primary)" : "var(--text-muted)",
              flexShrink: 0,
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </Box>

          <input
            ref={inputRef}
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!open) setOpen(true);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Search reports, programs, messages..."
            aria-label="Search workspace"
            style={{
              alignSelf: "stretch",
              flex: 1,
              minWidth: 0,
              border: "none",
              outline: "none",
              background: "transparent",
              color: "var(--text-primary)",
              fontSize: "13px",
              fontWeight: 500,
              fontFamily: "var(--font-sans)",
            }}
          />

          {query ? (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                setQuery("");
                inputRef.current?.focus();
              }}
              style={{
                background: "transparent",
                border: "none",
                padding: "2px 4px",
                fontSize: "11.5px",
                fontWeight: 600,
                color: "var(--text-primary)",
                textDecoration: "underline",
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              Clear
            </button>
          ) : (
            <Box
              style={{
                padding: "2px 6px",
                borderRadius: 5,
                backgroundColor: "var(--surface-card)",
                border: "1px solid var(--border-subtle)",
                fontSize: "10.5px",
                fontWeight: 700,
                fontFamily: "var(--font-mono)",
                color: "var(--text-muted)",
                flexShrink: 0,
              }}
            >
              ⌘ K
            </Box>
          )}
        </Box>

        {/* Anchored Search Results Popover */}
        {open && (
          <Box
            style={{
              position: "absolute",
              top: "calc(100% + 8px)",
              right: 0,
              width: 520,
              maxWidth: "calc(100vw - 32px)",
              background: "var(--search-panel-bg)",
              backdropFilter: "blur(24px) saturate(180%)",
              WebkitBackdropFilter: "blur(24px) saturate(180%)",
              border: "1px solid var(--search-panel-border)",
              borderRadius: 12,
              boxShadow: "var(--search-panel-shadow)",
              overflow: "hidden",
              zIndex: 250,
            }}
          >
            {renderResultsPanel()}
          </Box>
        )}
      </Box>

      {/* Mobile Search Modal */}
      <Modal
        opened={mobileOpen}
        onClose={() => setMobileOpen(false)}
        withCloseButton={false}
        size="lg"
        radius="lg"
        padding={0}
        styles={{
          content: {
            background: "var(--search-panel-bg)",
            backdropFilter: "blur(24px) saturate(180%)",
            WebkitBackdropFilter: "blur(24px) saturate(180%)",
            border: "1px solid var(--search-panel-border)",
            boxShadow: "var(--search-panel-shadow)",
            overflow: "hidden",
          },
        }}
      >
        <Box
          px="md"
          py="sm"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search reports, programs, messages..."
            style={{
              flex: 1,
              minWidth: 0,
              border: "none",
              outline: "none",
              background: "transparent",
              color: "var(--text-primary)",
              fontSize: "14px",
              fontWeight: 500,
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              style={{
                background: "transparent",
                border: "none",
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-primary)",
                textDecoration: "underline",
                cursor: "pointer",
              }}
            >
              Clear
            </button>
          )}
        </Box>
        {renderResultsPanel()}
      </Modal>
    </>
  );
}
