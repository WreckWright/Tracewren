"use client";

import { Box, Group, Stack, Text, Tooltip } from "@mantine/core";
import type { WorkBehindUi } from "./types";

/** Left column: remediation progress rows. Moved verbatim from WorkBehindSection (1 kLoC ceiling). */
export function WorkBehindProgress({ activeProgressTooltip, setActiveProgressTooltip, isMobile }: Pick<WorkBehindUi, "activeProgressTooltip" | "setActiveProgressTooltip" | "isMobile">) {
  return (
    <>
            <Box
              style={{
                flex: "1 1 340px",
                minWidth: 0,
                maxWidth: "100%",
                width: "100%",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <Stack gap="lg">
                <Text
                  size="sm"
                  fw={600}
                  style={{
                    color: "var(--text-secondary)",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    fontSize: "0.74rem",
                  }}
                >
                  Vulnerability Lifecycle Milestones
                </Text>

                {/* Progress Bar 1: Triage Complete with Beautified Designed Tooltip */}
                <Tooltip
                  withArrow
                  position="top"
                  withinPortal={true}
                  disabled={!isMobile}
                  opened={Boolean(isMobile && activeProgressTooltip === 1)}
                  events={{ hover: true, focus: true, touch: true }}
                  styles={{
                    tooltip: {
                      backgroundColor: "rgba(10, 22, 19, 0.96)",
                      backdropFilter: "blur(14px)",
                      WebkitBackdropFilter: "blur(14px)",
                      border: "1px solid rgba(255, 255, 255, 0.16)",
                      borderTop: "1.5px solid #10B981",
                      boxShadow:
                        "0 14px 34px -4px rgba(0, 0, 0, 0.65), 0 0 16px -2px rgba(16, 185, 129, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.12)",
                      borderRadius: 8,
                      padding: "8px 12px",
                      whiteSpace: "nowrap",
                      zIndex: 10000,
                      maxWidth: "calc(100vw - 24px)",
                      boxSizing: "border-box",
                    },
                    arrow: {
                      borderTop: "1px solid rgba(255, 255, 255, 0.16)",
                      backgroundColor: "rgba(10, 22, 19, 0.96)",
                    },
                  }}
                  label={
                    <Box style={{ display: "flex", flexDirection: "column", gap: "4px", whiteSpace: "nowrap" }}>
                      <Group gap={6} wrap="nowrap" align="center" style={{ whiteSpace: "nowrap" }}>
                        <span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: "50%",
                            backgroundColor: "#10B981",
                            boxShadow: "0 0 8px #10B981",
                            flexShrink: 0,
                          }}
                        />
                        <Text
                          fw={700}
                          style={{
                            fontSize: "0.68rem",
                            color: "#34D399",
                            letterSpacing: "0.05em",
                            fontFamily: "var(--font-mono)",
                            whiteSpace: "nowrap",
                          }}
                        >
                          TRIAGE COMPLETE
                        </Text>
                      </Group>
                      <Group gap={8} wrap="nowrap" align="center" style={{ whiteSpace: "nowrap" }}>
                        <Text
                          fw={800}
                          style={{
                            fontFamily: "var(--font-mono)",
                            fontSize: "0.96rem",
                            color: "#FFFFFF",
                            lineHeight: 1,
                            whiteSpace: "nowrap",
                          }}
                        >
                          48 / 50
                        </Text>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "2px 6px",
                            borderRadius: "4px",
                            fontSize: "0.68rem",
                            fontWeight: 700,
                            fontFamily: "var(--font-mono)",
                            backgroundColor: "rgba(16, 185, 129, 0.22)",
                            color: "#34D399",
                            lineHeight: 1,
                            whiteSpace: "nowrap",
                          }}
                        >
                          96%
                        </span>
                        <Text size="xs" style={{ color: "#CBD5E1", fontSize: "0.72rem", whiteSpace: "nowrap" }}>
                          · Mean 2.4h
                        </Text>
                      </Group>
                    </Box>
                  }
                >
                  <Box
                    data-progress-trigger="true"
                    style={{ cursor: "pointer" }}
                    onMouseEnter={() => setActiveProgressTooltip(1)}
                    onMouseLeave={() => setActiveProgressTooltip(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveProgressTooltip((prev) => (prev === 1 ? null : 1));
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setActiveProgressTooltip(null);
                    }}
                  >
                    <Group justify="space-between" mb={6} wrap="nowrap">
                      <Group gap={8} wrap="nowrap" align="center">
                        <Box
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: "50%",
                            backgroundColor: "#10B981",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          <svg
                            width="10"
                            height="10"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="#FFFFFF"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </Box>
                        <Text
                          size="sm"
                          fw={600}
                          style={{ color: "var(--text-primary)" }}
                        >
                          Triage complete
                        </Text>
                      </Group>
                      <Text
                        size="xs"
                        fw={600}
                        style={{
                          fontFamily: "var(--font-mono)",
                          color: "var(--text-primary)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        96% · 48/50
                      </Text>
                    </Group>

                    {/* Multi-Stage Visual Bar */}
                    <Box
                      style={{
                        height: 12,
                        borderRadius: 6,
                        backgroundColor: "var(--surface-subtle, #F0EDE6)",
                        overflow: "hidden",
                        position: "relative",
                      }}
                    >
                      <Box
                        style={{
                          width: "96%",
                          height: "100%",
                          backgroundColor: "#10B981",
                          borderRadius: 6,
                          transition: "width 400ms ease",
                        }}
                      />
                    </Box>
                    <Text
                      size="xs"
                      style={{
                        color: "var(--text-muted)",
                        marginTop: 4,
                        fontSize: "0.72rem",
                      }}
                    >
                      Mean triage time: 2.4 hours
                    </Text>
                  </Box>
                </Tooltip>

                {/* Progress Bar 2: Fix Deployed with Beautified Designed Tooltip */}
                <Tooltip
                  withArrow
                  position="top"
                  withinPortal={true}
                  disabled={!isMobile}
                  opened={Boolean(isMobile && activeProgressTooltip === 2)}
                  events={{ hover: true, focus: true, touch: true }}
                  styles={{
                    tooltip: {
                      backgroundColor: "rgba(10, 22, 19, 0.96)",
                      backdropFilter: "blur(14px)",
                      WebkitBackdropFilter: "blur(14px)",
                      border: "1px solid rgba(255, 255, 255, 0.16)",
                      borderTop: "1.5px solid #0D9488",
                      boxShadow:
                        "0 14px 34px -4px rgba(0, 0, 0, 0.65), 0 0 16px -2px rgba(13, 148, 136, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.12)",
                      borderRadius: 8,
                      padding: "8px 12px",
                      whiteSpace: "nowrap",
                      zIndex: 10000,
                      maxWidth: "calc(100vw - 24px)",
                      boxSizing: "border-box",
                    },
                    arrow: {
                      borderTop: "1px solid rgba(255, 255, 255, 0.16)",
                      backgroundColor: "rgba(10, 22, 19, 0.96)",
                    },
                  }}
                  label={
                    <Box style={{ display: "flex", flexDirection: "column", gap: "4px", whiteSpace: "nowrap" }}>
                      <Group gap={6} wrap="nowrap" align="center" style={{ whiteSpace: "nowrap" }}>
                        <span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: "50%",
                            backgroundColor: "#0D9488",
                            boxShadow: "0 0 8px #0D9488",
                            flexShrink: 0,
                          }}
                        />
                        <Text
                          fw={700}
                          style={{
                            fontSize: "0.68rem",
                            color: "#2DD4BF",
                            letterSpacing: "0.05em",
                            fontFamily: "var(--font-mono)",
                            whiteSpace: "nowrap",
                          }}
                        >
                          FIX DEPLOYED
                        </Text>
                      </Group>
                      <Group gap={8} wrap="nowrap" align="center" style={{ whiteSpace: "nowrap" }}>
                        <Text
                          fw={800}
                          style={{
                            fontFamily: "var(--font-mono)",
                            fontSize: "0.96rem",
                            color: "#FFFFFF",
                            lineHeight: 1,
                            whiteSpace: "nowrap",
                          }}
                        >
                          41 / 50
                        </Text>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "2px 6px",
                            borderRadius: "4px",
                            fontSize: "0.68rem",
                            fontWeight: 700,
                            fontFamily: "var(--font-mono)",
                            backgroundColor: "rgba(13, 148, 136, 0.22)",
                            color: "#2DD4BF",
                            lineHeight: 1,
                            whiteSpace: "nowrap",
                          }}
                        >
                          82%
                        </span>
                        <Text size="xs" style={{ color: "#CBD5E1", fontSize: "0.72rem", whiteSpace: "nowrap" }}>
                          · Mean 1.8d
                        </Text>
                      </Group>
                    </Box>
                  }
                >
                  <Box
                    data-progress-trigger="true"
                    style={{ cursor: "pointer" }}
                    onMouseEnter={() => setActiveProgressTooltip(2)}
                    onMouseLeave={() => setActiveProgressTooltip(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveProgressTooltip((prev) => (prev === 2 ? null : 2));
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setActiveProgressTooltip(null);
                    }}
                  >
                    <Group justify="space-between" mb={6} wrap="nowrap">
                      <Group gap={8} wrap="nowrap" align="center">
                        <Box
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: "50%",
                            backgroundColor: "#0D9488",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          <svg
                            width="10"
                            height="10"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="#FFFFFF"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </Box>
                        <Text
                          size="sm"
                          fw={600}
                          style={{ color: "var(--text-primary)" }}
                        >
                          Fix deployed
                        </Text>
                      </Group>
                      <Text
                        size="xs"
                        fw={600}
                        style={{
                          fontFamily: "var(--font-mono)",
                          color: "var(--text-primary)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        82% · 41/50
                      </Text>
                    </Group>

                    {/* Multi-Stage Visual Bar */}
                    <Box
                      style={{
                        height: 12,
                        borderRadius: 6,
                        backgroundColor: "var(--surface-subtle, #F0EDE6)",
                        overflow: "hidden",
                        position: "relative",
                      }}
                    >
                      <Box
                        style={{
                          width: "82%",
                          height: "100%",
                          backgroundColor: "#0D9488",
                          borderRadius: 6,
                          transition: "width 400ms ease",
                        }}
                      />
                    </Box>
                    <Text
                      size="xs"
                      style={{
                        color: "var(--text-muted)",
                        marginTop: 4,
                        fontSize: "0.72rem",
                      }}
                    >
                      Mean time to production deploy: 1.8 days
                    </Text>
                  </Box>
                </Tooltip>

                {/* Progress Bar 3: Verification Recorded with Beautified Designed Tooltip */}
                <Tooltip
                  withArrow
                  position="top"
                  withinPortal={true}
                  disabled={!isMobile}
                  opened={Boolean(isMobile && activeProgressTooltip === 3)}
                  events={{ hover: true, focus: true, touch: true }}
                  styles={{
                    tooltip: {
                      backgroundColor: "rgba(10, 22, 19, 0.96)",
                      backdropFilter: "blur(14px)",
                      WebkitBackdropFilter: "blur(14px)",
                      border: "1px solid rgba(255, 255, 255, 0.16)",
                      borderTop: "1.5px solid #0284C7",
                      boxShadow:
                        "0 14px 34px -4px rgba(0, 0, 0, 0.65), 0 0 16px -2px rgba(2, 132, 199, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.12)",
                      borderRadius: 8,
                      padding: "8px 12px",
                      whiteSpace: "nowrap",
                      zIndex: 10000,
                      maxWidth: "calc(100vw - 24px)",
                      boxSizing: "border-box",
                    },
                    arrow: {
                      borderTop: "1px solid rgba(255, 255, 255, 0.16)",
                      backgroundColor: "rgba(10, 22, 19, 0.96)",
                    },
                  }}
                  label={
                    <Box style={{ display: "flex", flexDirection: "column", gap: "4px", whiteSpace: "nowrap" }}>
                      <Group gap={6} wrap="nowrap" align="center" style={{ whiteSpace: "nowrap" }}>
                        <span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: "50%",
                            backgroundColor: "#0284C7",
                            boxShadow: "0 0 8px #0284C7",
                            flexShrink: 0,
                          }}
                        />
                        <Text
                          fw={700}
                          style={{
                            fontSize: "0.68rem",
                            color: "#38BDF8",
                            letterSpacing: "0.05em",
                            fontFamily: "var(--font-mono)",
                            whiteSpace: "nowrap",
                          }}
                        >
                          VERIFICATION RECORDED
                        </Text>
                      </Group>
                      <Group gap={8} wrap="nowrap" align="center" style={{ whiteSpace: "nowrap" }}>
                        <Text
                          fw={800}
                          style={{
                            fontFamily: "var(--font-mono)",
                            fontSize: "0.96rem",
                            color: "#FFFFFF",
                            lineHeight: 1,
                            whiteSpace: "nowrap",
                          }}
                        >
                          34 / 50
                        </Text>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "2px 6px",
                            borderRadius: "4px",
                            fontSize: "0.68rem",
                            fontWeight: 700,
                            fontFamily: "var(--font-mono)",
                            backgroundColor: "rgba(2, 132, 199, 0.22)",
                            color: "#38BDF8",
                            lineHeight: 1,
                            whiteSpace: "nowrap",
                          }}
                        >
                          68%
                        </span>
                        <Text size="xs" style={{ color: "#CBD5E1", fontSize: "0.72rem", whiteSpace: "nowrap" }}>
                          · 0 regressions
                        </Text>
                      </Group>
                    </Box>
                  }
                >
                  <Box
                    data-progress-trigger="true"
                    style={{ cursor: "pointer" }}
                    onMouseEnter={() => setActiveProgressTooltip(3)}
                    onMouseLeave={() => setActiveProgressTooltip(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveProgressTooltip((prev) => (prev === 3 ? null : 3));
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setActiveProgressTooltip(null);
                    }}
                  >
                    <Group justify="space-between" mb={6} wrap="nowrap">
                      <Group gap={8} wrap="nowrap" align="center">
                        <Box
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: "50%",
                            backgroundColor: "#0284C7",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          <svg
                            width="10"
                            height="10"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="#FFFFFF"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                        </Box>
                        <Text
                          size="sm"
                          fw={600}
                          style={{ color: "var(--text-primary)" }}
                        >
                          Verification recorded
                        </Text>
                      </Group>
                      <Text
                        size="xs"
                        fw={600}
                        style={{
                          fontFamily: "var(--font-mono)",
                          color: "var(--text-primary)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        68% · 34/50
                      </Text>
                    </Group>

                    {/* Multi-Stage Visual Bar */}
                    <Box
                      style={{
                        height: 12,
                        borderRadius: 6,
                        backgroundColor: "var(--surface-subtle, #F0EDE6)",
                        overflow: "hidden",
                        position: "relative",
                      }}
                    >
                      <Box
                        style={{
                          width: "68%",
                          height: "100%",
                          backgroundColor: "#0284C7",
                          borderRadius: 6,
                          transition: "width 400ms ease",
                        }}
                      />
                    </Box>
                    <Text
                      size="xs"
                      style={{
                        color: "var(--text-muted)",
                        marginTop: 4,
                        fontSize: "0.72rem",
                      }}
                    >
                      Researcher retest outcome documented
                    </Text>
                  </Box>
                </Tooltip>
              </Stack>

              <Text
                size="xs"
                style={{
                  color: "var(--text-muted)",
                  marginTop: "1.25rem",
                  fontSize: "0.78rem",
                  fontStyle: "italic",
                }}
              >
                Deployment and verification are tracked separately.
              </Text>
            </Box>
    </>
  );
}
