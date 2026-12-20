"use client";

import { Box, Group, Text } from "@mantine/core";
import { SLICE_DATA } from "./slice-data";
import type { WorkBehindUi } from "./types";

/** Status donut chart. Moved verbatim from WorkBehindSection (1 kLoC ceiling). */
export function WorkBehindDonut({ activeSlice, setActiveSlice }: Pick<WorkBehindUi, "activeSlice" | "setActiveSlice">) {
  return (
    <>
              <Box
                data-pill-trigger="true"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveSlice(null);
                }}
                style={{
                  width: "100%",
                  minHeight: "44px",
                  borderRadius: "8px",
                  backgroundColor: activeSlice
                    ? "rgba(10, 22, 19, 0.96)"
                    : "var(--surface-subtle, #F8F7F3)",
                  backdropFilter: activeSlice ? "blur(14px)" : "none",
                  WebkitBackdropFilter: activeSlice ? "blur(14px)" : "none",
                  border: activeSlice
                    ? `1px solid ${SLICE_DATA[activeSlice].color}`
                    : "1px solid var(--border-subtle, #E5E2DA)",
                  borderTop: activeSlice
                    ? `1.5px solid ${SLICE_DATA[activeSlice].color}`
                    : "1px solid var(--border-subtle, #E5E2DA)",
                  padding: "7px 10px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  transition: "all 180ms ease",
                  marginBottom: "0.85rem",
                  cursor: activeSlice ? "pointer" : "default",
                  boxShadow: activeSlice
                    ? `0 10px 28px -4px rgba(0,0,0,0.4), 0 0 16px -2px ${SLICE_DATA[activeSlice].color}40, inset 0 1px 0 rgba(255,255,255,0.12)`
                    : "none",
                }}
              >
                {activeSlice ? (
                  <Group
                    justify="space-between"
                    align="center"
                    style={{ width: "100%" }}
                    wrap="nowrap"
                  >
                    <Group gap={6} wrap="nowrap" align="center" style={{ flexShrink: 0, minWidth: 0 }}>
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          backgroundColor: SLICE_DATA[activeSlice].color,
                          boxShadow: `0 0 8px ${SLICE_DATA[activeSlice].color}`,
                          flexShrink: 0,
                        }}
                      />
                      <Text
                        fw={700}
                        style={{
                          fontSize: "0.72rem",
                          color: SLICE_DATA[activeSlice].color,
                          letterSpacing: "0.04em",
                          fontFamily: "var(--font-mono)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {SLICE_DATA[activeSlice].label.toUpperCase()}
                      </Text>
                    </Group>
                    <Group gap={6} wrap="nowrap" align="center" style={{ flexShrink: 0 }}>
                      <Text
                        fw={800}
                        style={{
                          fontFamily: "var(--font-mono)",
                          fontSize: "0.88rem",
                          color: "#FFFFFF",
                          lineHeight: 1,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {SLICE_DATA[activeSlice].count} / 50
                      </Text>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "2px 6px",
                          borderRadius: "4px",
                          fontSize: "0.68rem",
                          fontWeight: 700,
                          fontFamily: "var(--font-mono)",
                          backgroundColor: `${SLICE_DATA[activeSlice].color}26`,
                          color: SLICE_DATA[activeSlice].color,
                          lineHeight: 1,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {SLICE_DATA[activeSlice].share}
                      </span>
                      {/* Secondary detail string visible on tablet and desktop, hidden on xs (320-400px) */}
                      <Text
                        size="xs"
                        className="mantine-visible-from-sm"
                        style={{ color: "#CBD5E1", fontSize: "0.7rem", whiteSpace: "nowrap" }}
                      >
                        · {SLICE_DATA[activeSlice].detail}
                      </Text>
                    </Group>
                  </Group>
                ) : (
                  <Group
                    justify="space-between"
                    align="center"
                    style={{ width: "100%" }}
                    wrap="nowrap"
                  >
                    <Group gap={6} wrap="nowrap" align="center" style={{ minWidth: 0, flexShrink: 1 }}>
                      <span
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: "50%",
                          backgroundColor: "var(--text-muted)",
                          opacity: 0.6,
                          flexShrink: 0,
                        }}
                      />
                      {/* Desktop / tablet instruction */}
                      <Text
                        size="xs"
                        fw={500}
                        className="mantine-visible-from-sm"
                        style={{
                          color: "var(--text-muted)",
                          fontSize: "0.74rem",
                          whiteSpace: "nowrap",
                        }}
                      >
                        Hover slice or legend for exact metrics
                      </Text>
                      {/* Mobile / xs instruction (320px-400px) - never halves or wraps */}
                      <Text
                        size="xs"
                        fw={500}
                        className="mantine-hidden-from-sm"
                        style={{
                          color: "var(--text-muted)",
                          fontSize: "0.72rem",
                          whiteSpace: "nowrap",
                        }}
                      >
                        Hover / tap for metrics
                      </Text>
                    </Group>
                    {/* Desktop / tablet badge */}
                    <span
                      className="mantine-visible-from-sm"
                      style={{
                        display: "inline-block",
                        padding: "2px 8px",
                        borderRadius: "4px",
                        fontSize: "0.72rem",
                        fontWeight: 700,
                        fontFamily: "var(--font-mono)",
                        backgroundColor: "var(--surface-subtle, #F0EDE6)",
                        color: "var(--text-primary)",
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                      }}
                    >
                      50 Findings Total
                    </span>
                    {/* Mobile / xs badge (320px-400px) - clean and compact */}
                    <span
                      className="mantine-hidden-from-sm"
                      style={{
                        display: "inline-block",
                        padding: "2px 6px",
                        borderRadius: "4px",
                        fontSize: "0.7rem",
                        fontWeight: 700,
                        fontFamily: "var(--font-mono)",
                        backgroundColor: "var(--surface-subtle, #F0EDE6)",
                        color: "var(--text-primary)",
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                      }}
                    >
                      50 Total
                    </span>
                  </Group>
                )}
              </Box>
    </>
  );
}
