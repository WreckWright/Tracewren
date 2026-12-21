"use client";

import { Box, Grid, Group, Text, Tooltip } from "@mantine/core";
import type { WorkBehindUi } from "./types";

/** Per-status breakdown cards. Moved verbatim from WorkBehindSection (1 kLoC ceiling). */
export function WorkBehindSliceCards({ activeSlice, setActiveSlice, isMobile }: Pick<WorkBehindUi, "activeSlice" | "setActiveSlice" | "isMobile">) {
  return (
    <>
              <Grid gap="xs" mt="md" style={{ width: "100%" }}>
                {/* Legend Item 1: Verified Fix */}
                <Grid.Col span={{ base: 12, sm: 6 }}>
                  <Tooltip
                    withArrow
                    position="top"
                    withinPortal={true}
                    disabled={!isMobile}
                    opened={Boolean(isMobile && activeSlice === "verified")}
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
                            VERIFIED FIX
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
                            27 / 50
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
                            54%
                          </span>
                          <Text size="xs" style={{ color: "#CBD5E1", fontSize: "0.7rem", whiteSpace: "nowrap" }}>
                            · Signed retest
                          </Text>
                        </Group>
                      </Box>
                    }
                  >
                    <Group
                      data-legend-trigger="verified"
                      gap={8}
                      wrap="nowrap"
                      align="center"
                      style={{
                        cursor: "pointer",
                        padding: "4px 6px",
                        borderRadius: 6,
                        backgroundColor:
                          activeSlice === "verified"
                            ? "var(--surface-subtle, #F0EDE6)"
                            : "transparent",
                        transition: "background-color 150ms ease",
                      }}
                      onMouseEnter={() => setActiveSlice("verified")}
                      onMouseLeave={() => setActiveSlice(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveSlice((prev) => (prev === "verified" ? null : "verified"));
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setActiveSlice(null);
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          backgroundColor: "#10B981",
                          flexShrink: 0,
                          display: "inline-block",
                        }}
                        aria-hidden="true"
                      />
                      <Text
                        size="xs"
                        style={{
                          color: "var(--text-primary)",
                          lineHeight: 1.2,
                          fontWeight: activeSlice === "verified" ? 700 : 500,
                        }}
                      >
                        Verified fix (54%)
                      </Text>
                    </Group>
                  </Tooltip>
                </Grid.Col>

                {/* Legend Item 2: Retest Pending */}
                <Grid.Col span={{ base: 12, sm: 6 }}>
                  <Tooltip
                    withArrow
                    position="top"
                    withinPortal={true}
                    disabled={!isMobile}
                    opened={Boolean(isMobile && activeSlice === "pending")}
                    events={{ hover: true, focus: true, touch: true }}
                    styles={{
                      tooltip: {
                        backgroundColor: "rgba(10, 22, 19, 0.96)",
                        backdropFilter: "blur(14px)",
                        WebkitBackdropFilter: "blur(14px)",
                        border: "1px solid rgba(255, 255, 255, 0.16)",
                        borderTop: "1.5px solid #F59E0B",
                        boxShadow:
                          "0 14px 34px -4px rgba(0, 0, 0, 0.65), 0 0 16px -2px rgba(245, 158, 11, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.12)",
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
                              backgroundColor: "#F59E0B",
                              boxShadow: "0 0 8px #F59E0B",
                              flexShrink: 0,
                            }}
                          />
                          <Text
                            fw={700}
                            style={{
                              fontSize: "0.68rem",
                              color: "#FBBF24",
                              letterSpacing: "0.05em",
                              fontFamily: "var(--font-mono)",
                              whiteSpace: "nowrap",
                            }}
                          >
                            RETEST PENDING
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
                            13 / 50
                          </Text>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "2px 6px",
                              borderRadius: "4px",
                              fontSize: "0.68rem",
                              fontWeight: 700,
                              fontFamily: "var(--font-mono)",
                              backgroundColor: "rgba(245, 158, 11, 0.22)",
                              color: "#FBBF24",
                              lineHeight: 1,
                              whiteSpace: "nowrap",
                            }}
                          >
                            26%
                          </span>
                          <Text size="xs" style={{ color: "#CBD5E1", fontSize: "0.7rem", whiteSpace: "nowrap" }}>
                            · Awaiting retest
                          </Text>
                        </Group>
                      </Box>
                    }
                  >
                    <Group
                      data-legend-trigger="pending"
                      gap={8}
                      wrap="nowrap"
                      align="center"
                      style={{
                        cursor: "pointer",
                        padding: "4px 6px",
                        borderRadius: 6,
                        backgroundColor:
                          activeSlice === "pending"
                            ? "var(--surface-subtle, #F0EDE6)"
                            : "transparent",
                        transition: "background-color 150ms ease",
                      }}
                      onMouseEnter={() => setActiveSlice("pending")}
                      onMouseLeave={() => setActiveSlice(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveSlice((prev) => (prev === "pending" ? null : "pending"));
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setActiveSlice(null);
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          backgroundColor: "#F59E0B",
                          flexShrink: 0,
                          display: "inline-block",
                        }}
                        aria-hidden="true"
                      />
                      <Text
                        size="xs"
                        style={{
                          color: "var(--text-primary)",
                          lineHeight: 1.2,
                          fontWeight: activeSlice === "pending" ? 700 : 500,
                        }}
                      >
                        Retest pending (26%)
                      </Text>
                    </Group>
                  </Tooltip>
                </Grid.Col>

                {/* Legend Item 3: Fix Deployed */}
                <Grid.Col span={{ base: 12, sm: 6 }}>
                  <Tooltip
                    withArrow
                    position="top"
                    withinPortal={true}
                    disabled={!isMobile}
                    opened={Boolean(isMobile && activeSlice === "deployed")}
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
                            6 / 50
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
                            12%
                          </span>
                          <Text size="xs" style={{ color: "#CBD5E1", fontSize: "0.7rem", whiteSpace: "nowrap" }}>
                            · Release v0.8.4
                          </Text>
                        </Group>
                      </Box>
                    }
                  >
                    <Group
                      data-legend-trigger="deployed"
                      gap={8}
                      wrap="nowrap"
                      align="center"
                      style={{
                        cursor: "pointer",
                        padding: "4px 6px",
                        borderRadius: 6,
                        backgroundColor:
                          activeSlice === "deployed"
                            ? "var(--surface-subtle, #F0EDE6)"
                            : "transparent",
                        transition: "background-color 150ms ease",
                      }}
                      onMouseEnter={() => setActiveSlice("deployed")}
                      onMouseLeave={() => setActiveSlice(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveSlice((prev) => (prev === "deployed" ? null : "deployed"));
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setActiveSlice(null);
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          backgroundColor: "#0284C7",
                          flexShrink: 0,
                          display: "inline-block",
                        }}
                        aria-hidden="true"
                      />
                      <Text
                        size="xs"
                        style={{
                          color: "var(--text-primary)",
                          lineHeight: 1.2,
                          fontWeight: activeSlice === "deployed" ? 700 : 500,
                        }}
                      >
                        Deployed (12%)
                      </Text>
                    </Group>
                  </Tooltip>
                </Grid.Col>

                {/* Legend Item 4: Under Triage */}
                <Grid.Col span={{ base: 12, sm: 6 }}>
                  <Tooltip
                    withArrow
                    position="top"
                    withinPortal={true}
                    disabled={!isMobile}
                    opened={Boolean(isMobile && activeSlice === "triaged")}
                    events={{ hover: true, focus: true, touch: true }}
                    styles={{
                      tooltip: {
                        backgroundColor: "rgba(10, 22, 19, 0.96)",
                        backdropFilter: "blur(14px)",
                        WebkitBackdropFilter: "blur(14px)",
                        border: "1px solid rgba(255, 255, 255, 0.16)",
                        borderTop: "1.5px solid #64748B",
                        boxShadow:
                          "0 14px 34px -4px rgba(0, 0, 0, 0.65), 0 0 16px -2px rgba(100, 116, 139, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.12)",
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
                              backgroundColor: "#64748B",
                              boxShadow: "0 0 8px #64748B",
                              flexShrink: 0,
                            }}
                          />
                          <Text
                            fw={700}
                            style={{
                              fontSize: "0.68rem",
                              color: "#CBD5E1",
                              letterSpacing: "0.05em",
                              fontFamily: "var(--font-mono)",
                              whiteSpace: "nowrap",
                            }}
                          >
                            UNDER TRIAGE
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
                            4 / 50
                          </Text>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "2px 6px",
                              borderRadius: "4px",
                              fontSize: "0.68rem",
                              fontWeight: 700,
                              fontFamily: "var(--font-mono)",
                              backgroundColor: "rgba(100, 116, 139, 0.22)",
                              color: "#CBD5E1",
                              lineHeight: 1,
                              whiteSpace: "nowrap",
                            }}
                          >
                            8%
                          </span>
                          <Text size="xs" style={{ color: "#CBD5E1", fontSize: "0.7rem", whiteSpace: "nowrap" }}>
                            · Intake queue
                          </Text>
                        </Group>
                      </Box>
                    }
                  >
                    <Group
                      data-legend-trigger="triaged"
                      gap={8}
                      wrap="nowrap"
                      align="center"
                      style={{
                        cursor: "pointer",
                        padding: "4px 6px",
                        borderRadius: 6,
                        backgroundColor:
                          activeSlice === "triaged"
                            ? "var(--surface-subtle, #F0EDE6)"
                            : "transparent",
                        transition: "background-color 150ms ease",
                      }}
                      onMouseEnter={() => setActiveSlice("triaged")}
                      onMouseLeave={() => setActiveSlice(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveSlice((prev) => (prev === "triaged" ? null : "triaged"));
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setActiveSlice(null);
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          backgroundColor: "#64748B",
                          flexShrink: 0,
                          display: "inline-block",
                        }}
                        aria-hidden="true"
                      />
                      <Text
                        size="xs"
                        style={{
                          color: "var(--text-primary)",
                          lineHeight: 1.2,
                          fontWeight: activeSlice === "triaged" ? 700 : 500,
                        }}
                      >
                        Triaged (8%)
                      </Text>
                    </Group>
                  </Tooltip>
                </Grid.Col>
              </Grid>
    </>
  );
}
