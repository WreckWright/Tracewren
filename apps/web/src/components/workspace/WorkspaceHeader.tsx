import React, { useEffect, useMemo, useState } from "react";
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Group,
  Menu,
  Text,
} from "@mantine/core";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { WorkspaceSearchBar } from "./WorkspaceSearchBar";
import {
  DiscussionMessageItem,
  Membership,
  ProgramItem,
  ReportItem,
  TriageMemberItem,
  UserProfile,
  ViewMode,
} from "./types";

interface WorkspaceHeaderProps {
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  selectedReportId: string;
  activeOrg?: Membership;
  user: UserProfile | null;
  setMobileMenuOpen: (open: boolean) => void;
  setSelectedReportId: (id: string) => void;
  selectedProgramSlug?: string | null;
  onSelectProgramSlug?: (slug: string | null) => void;
  activeReportStatus?: string;
  reportsList?: ReportItem[];
  programsList?: ProgramItem[];
  discussions?: DiscussionMessageItem[];
  triageMembers?: TriageMemberItem[];
}

interface WorkspaceNotificationItem {
  id: string;
  title: string;
  subtitle: string;
  targetView: ViewMode;
  targetReportId: string;
}

export const WorkspaceHeader: React.FC<WorkspaceHeaderProps> = ({
  viewMode,
  setViewMode,
  selectedReportId,
  activeOrg,
  user,
  setMobileMenuOpen,
  setSelectedReportId,
  selectedProgramSlug,
  onSelectProgramSlug,
  activeReportStatus,
  reportsList = [],
  programsList = [],
  discussions = [],
  triageMembers = [],
}) => {
  const storageKey = `caulvyn_read_notif_${activeOrg?.organizationId || "default"}`;
  const [readIds, setReadIds] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setReadIds(parsed);
        } else {
          setReadIds([]);
        }
      } catch {
        setReadIds([]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [storageKey]);

  const notifications = useMemo<WorkspaceNotificationItem[]>(() => {
    const items: WorkspaceNotificationItem[] = [];

    // 1. Retest-pending reports take top priority
    for (const r of reportsList) {
      if (r.status === "Retest pending") {
        items.push({
          id: `retest-${r.id}`,
          title: `Retest Pending · ${r.reportId || r.id}`,
          subtitle: r.title,
          targetView: "report",
          targetReportId: r.id,
        });
      }
    }

    // 2. Recent discussion messages (most recent first, excluding own messages if identifiable)
    const currentName = (user?.fullName || "").trim().toLowerCase();
    const recentMsgs = [...discussions].reverse();
    for (const m of recentMsgs) {
      if (currentName && m.senderName.trim().toLowerCase() === currentName) {
        continue;
      }
      items.push({
        id: `msg-${m.id}`,
        title: `New Message · ${m.reportId}`,
        subtitle: `${m.senderName}: ${m.content.slice(0, 56)}${m.content.length > 56 ? "..." : ""}`,
        targetView: "discussions",
        targetReportId: m.reportId,
      });
      if (items.length >= 6) break;
    }

    // 3. Active intake reports under review
    for (const r of reportsList) {
      if (items.length >= 6) break;
      if (r.status === "Under review" || r.status === "Triaged") {
        items.push({
          id: `report-${r.id}`,
          title: `${r.status} · ${r.reportId || r.id}`,
          subtitle: `${r.title} (${r.reporter || "Anonymous Researcher"})`,
          targetView: "report",
          targetReportId: r.id,
        });
      }
    }

    return items.slice(0, 6);
  }, [reportsList, discussions, user?.fullName]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !readIds.includes(n.id)).length,
    [notifications, readIds],
  );

  const persistReadIds = (next: string[]) => {
    setReadIds(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {}
    }
  };

  const handleNotificationClick = (item: WorkspaceNotificationItem) => {
    if (!readIds.includes(item.id)) {
      persistReadIds([...readIds, item.id]);
    }
    if (item.targetReportId) {
      setSelectedReportId(item.targetReportId);
    }
    setViewMode(item.targetView);
  };

  const handleMarkAllRead = () => {
    const allIds = Array.from(new Set([...readIds, ...notifications.map((n) => n.id)]));
    persistReadIds(allIds);
  };

  return (
    <Box
      component="header"
      px={{ base: 16, sm: 24, md: 32 }}
      style={{
        height: 60,
        borderBottom: "1px solid var(--border-subtle)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 16,
        backgroundColor: "var(--canvas-bg)",
        boxShadow: "var(--header-shadow)",
        position: "sticky",
        top: 0,
        zIndex: 50,
      }}
    >
      {/* Left: Hamburger (mobile) + Clean Workspace Context & Active View Title */}
      <Group gap={10} align="center" wrap="nowrap" style={{ minWidth: 0, flex: 1, overflow: "hidden" }}>
        <ActionIcon
          variant="subtle"
          color="gray"
          hiddenFrom="md"
          size={44}
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open mobile navigation menu"
          style={{ flexShrink: 0, width: 44, height: 44, minWidth: 44, minHeight: 44 }}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </ActionIcon>

        {/* Clean Workspace Org Pill */}
        <button
          type="button"
          onClick={() => setViewMode("workspaces")}
          title="Switch Workspace"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            height: 32,
            padding: "0 10px 0 6px",
            borderRadius: 8,
            backgroundColor: "var(--accent-slate-bg)",
            border: "1px solid var(--accent-slate-border)",
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          <Box
            style={{
              width: 20,
              height: 20,
              borderRadius: 5,
              backgroundColor: "var(--accent-slate-strong)",
              color: "var(--canvas-bg)",
              fontSize: "11px",
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {(activeOrg?.organizationName || "W").charAt(0).toUpperCase()}
          </Box>
          <Text
            size="xs"
            fw={600}
            truncate
            maw={{ base: 90, sm: 150 }}
            style={{ color: "var(--text-primary)" }}
          >
            {activeOrg?.organizationName || "Workspace"}
          </Text>
        </button>

        <Text size="sm" c="dimmed" visibleFrom="xs" style={{ flexShrink: 0, opacity: 0.5 }}>
          /
        </Text>

        {/* Clean Active View Title */}
        {viewMode === "report" ? (
          <Group gap={8} align="center" wrap="nowrap" style={{ minWidth: 0, overflow: "hidden" }}>
            <Text
              size="sm"
              fw={500}
              visibleFrom="sm"
              style={{ cursor: "pointer", color: "var(--text-muted)", flexShrink: 0 }}
              onClick={() => setViewMode("reports")}
            >
              Reports
            </Text>
            <Text size="sm" c="dimmed" visibleFrom="sm" style={{ flexShrink: 0, opacity: 0.5 }}>
              /
            </Text>
            <Text size="sm" fw={700} ff="monospace" style={{ color: "var(--text-primary)", flexShrink: 0 }}>
              {selectedReportId}
            </Text>
            {activeReportStatus && (
              <Badge size="xs" variant="light" color={activeReportStatus === "Resolved" ? "teal" : activeReportStatus === "Retest pending" ? "orange" : "blue"}>
                {activeReportStatus}
              </Badge>
            )}
          </Group>
        ) : (
          <Group gap={8} align="center" wrap="nowrap" style={{ minWidth: 0, overflow: "hidden" }}>
            <Text size="sm" fw={700} truncate style={{ color: "var(--text-primary)" }}>
              {viewMode === "dashboard" && "Governance Overview"}
              {viewMode === "workspaces" && "Workspaces"}
              {viewMode === "programs" && "In-House Programs"}
              {viewMode === "reports" && "Vulnerability Reports"}
              {viewMode === "cvss-calculator" && "CVSS 3.1 Calculator"}
              {viewMode === "triage-members" && "Triage Team"}
              {viewMode === "discussions" && "Dual-Lane Discussions"}
            </Text>
            {viewMode === "reports" && selectedProgramSlug && (
              <Badge size="xs" variant="outline" color="teal" style={{ flexShrink: 0 }}>
                {selectedProgramSlug}
              </Badge>
            )}
          </Group>
        )}
      </Group>

      {/* Right Controls (pixel-exact 36px height & balanced 12px spacing) */}
      <Group gap={12} align="center" wrap="nowrap" style={{ flexShrink: 0 }}>
        <WorkspaceSearchBar
          reportsList={reportsList}
          programsList={programsList}
          discussions={discussions}
          triageMembers={triageMembers}
          onNavigateView={setViewMode}
          onSelectReport={(reportId, targetView = "report") => {
            setSelectedReportId(reportId);
            setViewMode(targetView);
          }}
          onSelectProgram={(slug) => {
            if (onSelectProgramSlug) onSelectProgramSlug(slug);
            setViewMode("reports");
          }}
        />

        {/* Notifications Popover (Live Workspace Activity) */}
        <Menu shadow="md" width={340} position="bottom-end">
          <Menu.Target>
            <ActionIcon
              variant="default"
              size={44}
              radius="md"
              aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
              title="Active Triage Alerts & Recent Activity"
              style={{
                width: 44,
                height: 44,
                minHeight: 44,
                boxSizing: "border-box",
                position: "relative",
                border: "1px solid var(--border-subtle)",
                backgroundColor: "var(--surface-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {unreadCount > 0 && (
                <Box
                  style={{
                    position: "absolute",
                    top: 3,
                    right: 3,
                    minWidth: 14,
                    height: 14,
                    padding: "0 3px",
                    borderRadius: 7,
                    backgroundColor: "var(--accent-coral)",
                    color: "#FFFFFF",
                    fontSize: "9px",
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    lineHeight: 1,
                    boxShadow: "0 0 0 1px var(--surface-subtle)",
                  }}
                >
                  {unreadCount}
                </Box>
              )}
            </ActionIcon>
          </Menu.Target>

          <Menu.Dropdown style={{ backgroundColor: "var(--surface-card)", overflow: "hidden" }}>
            <Box p="xs">
              <Group justify="space-between" mb="xs" wrap="nowrap">
                <Text size="xs" fw={700} style={{ color: "var(--text-primary)" }}>
                  Activity &amp; Notifications
                </Text>
                <Group gap={8} wrap="nowrap">
                  <Text size="10px" fw={700} c={unreadCount > 0 ? "teal" : "dimmed"}>
                    {unreadCount} Unread
                  </Text>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleMarkAllRead();
                      }}
                      style={{
                        background: "transparent",
                        border: "none",
                        padding: 0,
                        margin: 0,
                        fontSize: "10px",
                        fontWeight: 600,
                        color: "var(--color-primary)",
                        cursor: "pointer",
                        textDecoration: "underline",
                      }}
                    >
                      Mark all read
                    </button>
                  )}
                </Group>
              </Group>
              <Menu.Divider />
              {notifications.length === 0 ? (
                <Box py="md" style={{ textAlign: "center" }}>
                  <Text size="xs" c="dimmed">
                    All caught up — no pending alerts.
                  </Text>
                </Box>
              ) : (
                notifications.map((item) => {
                  const isUnread = !readIds.includes(item.id);
                  return (
                    <Menu.Item
                      key={item.id}
                      styles={{
                        item: {
                          padding: "8px 10px",
                          backgroundColor: isUnread ? "var(--surface-subtle)" : "transparent",
                          borderRadius: 6,
                          marginTop: 4,
                        },
                        itemLabel: {
                          minWidth: 0,
                          overflow: "hidden",
                        },
                      }}
                      onClick={() => handleNotificationClick(item)}
                    >
                      <Group justify="space-between" align="center" wrap="nowrap" gap="xs" style={{ width: "100%", minWidth: 0 }}>
                        <Box style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
                          <Text size="xs" fw={isUnread ? 700 : 500} truncate style={{ color: "var(--text-primary)" }}>
                            {item.title}
                          </Text>
                          <Text size="11px" c="dimmed" truncate>
                            {item.subtitle}
                          </Text>
                        </Box>
                        {isUnread && (
                          <Box
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: "50%",
                              backgroundColor: "var(--color-primary)",
                              flexShrink: 0,
                            }}
                          />
                        )}
                      </Group>
                    </Menu.Item>
                  );
                })
              )}
            </Box>
          </Menu.Dropdown>
        </Menu>

        {!activeOrg?.onboardingCompletedAt && (
          <Button
            component="a"
            href={`/onboarding${activeOrg?.organizationSlug ? `?slug=${encodeURIComponent(activeOrg.organizationSlug)}` : ""}`}
            size="sm"
            radius="md"
            variant="light"
            visibleFrom="sm"
            styles={{
              root: {
                height: 36,
                minHeight: 36,
                paddingLeft: 14,
                paddingRight: 14,
                fontSize: "12.5px",
                fontWeight: 600,
                boxSizing: "border-box",
                backgroundColor: "rgba(250, 195, 144, 0.28)",
                color: "var(--accent-terracotta)",
                border: "1px solid rgba(249, 126, 109, 0.30)",
              },
            }}
          >
            Setup Wizard
          </Button>
        )}

        <ThemeToggle size={36} />

        {/* User Avatar */}
        <Box
          style={{
            width: 36,
            height: 36,
            minHeight: 36,
            boxSizing: "border-box",
            borderRadius: "50%",
            backgroundColor: "var(--accent-aqua)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "13px",
            fontWeight: 700,
            color: "var(--color-primary)",
            cursor: "pointer",
            flexShrink: 0,
          }}
          title={user?.email || "User"}
        >
          {user?.fullName?.charAt(0) || user?.email?.charAt(0).toUpperCase() || "T"}
        </Box>
      </Group>
    </Box>
  );
};
