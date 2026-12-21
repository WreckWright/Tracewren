"use client";

import { Box, Text } from "@mantine/core";
import { SLICE_DATA } from "./slice-data";
import type { WorkBehindUi } from "./types";

/** Donut legend. Moved verbatim from WorkBehindSection (1 kLoC ceiling). */
export function WorkBehindLegend({ activeSlice, setActiveSlice }: Pick<WorkBehindUi, "activeSlice" | "setActiveSlice">) {
  return (
    <>
              <Box
                style={{
                  position: "relative",
                  width: 170,
                  height: 170,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg
                  width="170"
                  height="170"
                  viewBox="0 0 170 170"
                  style={{ transform: "rotate(-90deg)" }}
                  aria-hidden="true"
                >
                  {/* Background Track */}
                  <circle
                    cx="85"
                    cy="85"
                    r="62"
                    fill="none"
                    stroke="var(--surface-subtle, #F0EDE6)"
                    strokeWidth="20"
                  />

                  {/* Slice 1: Verified Fix (54%) */}
                  <circle
                    data-slice-trigger="true"
                    cx="85"
                    cy="85"
                    r="62"
                    fill="none"
                    stroke="#10B981"
                    strokeWidth={activeSlice === "verified" ? 25 : 20}
                    opacity={
                      activeSlice && activeSlice !== "verified" ? 0.35 : 1
                    }
                    strokeDasharray="210.5 389.5"
                    strokeDashoffset="0"
                    style={{
                      pointerEvents: "stroke",
                      cursor: "pointer",
                      transition: "stroke-width 150ms ease, opacity 150ms ease",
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
                  />

                  {/* Slice 2: Retest Pending (26%) */}
                  <circle
                    data-slice-trigger="true"
                    cx="85"
                    cy="85"
                    r="62"
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth={activeSlice === "pending" ? 25 : 20}
                    opacity={
                      activeSlice && activeSlice !== "pending" ? 0.35 : 1
                    }
                    strokeDasharray="101.3 389.5"
                    strokeDashoffset="-210.5"
                    style={{
                      pointerEvents: "stroke",
                      cursor: "pointer",
                      transition: "stroke-width 150ms ease, opacity 150ms ease",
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
                  />

                  {/* Slice 3: Fix Deployed (12%) */}
                  <circle
                    data-slice-trigger="true"
                    cx="85"
                    cy="85"
                    r="62"
                    fill="none"
                    stroke="#0284C7"
                    strokeWidth={activeSlice === "deployed" ? 25 : 20}
                    opacity={
                      activeSlice && activeSlice !== "deployed" ? 0.35 : 1
                    }
                    strokeDasharray="46.7 389.5"
                    strokeDashoffset="-311.8"
                    style={{
                      pointerEvents: "stroke",
                      cursor: "pointer",
                      transition: "stroke-width 150ms ease, opacity 150ms ease",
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
                  />

                  {/* Slice 4: Under Triage (8%) */}
                  <circle
                    data-slice-trigger="true"
                    cx="85"
                    cy="85"
                    r="62"
                    fill="none"
                    stroke="#64748B"
                    strokeWidth={activeSlice === "triaged" ? 25 : 20}
                    opacity={
                      activeSlice && activeSlice !== "triaged" ? 0.35 : 1
                    }
                    strokeDasharray="31.2 389.5"
                    strokeDashoffset="-358.5"
                    style={{
                      pointerEvents: "stroke",
                      cursor: "pointer",
                      transition: "stroke-width 150ms ease, opacity 150ms ease",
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
                  />
                </svg>

                {/* Donut Chart Center Text (Dynamic per active slice) */}
                <Box
                  style={{
                    position: "absolute",
                    textAlign: "center",
                    userSelect: "none",
                    pointerEvents: "none",
                    transition: "all 150ms ease",
                  }}
                >
                  <Text
                    fw={800}
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: "1.75rem",
                      lineHeight: 1,
                      color: activeSlice
                        ? SLICE_DATA[activeSlice].color
                        : "var(--text-primary)",
                      letterSpacing: "-0.03em",
                      transition: "color 150ms ease",
                    }}
                  >
                    {activeSlice ? SLICE_DATA[activeSlice].count : "50"}
                  </Text>
                  <Text
                    size="xs"
                    style={{
                      color: "var(--text-muted)",
                      fontSize: "0.72rem",
                      fontWeight: 600,
                      marginTop: 2,
                    }}
                  >
                    {activeSlice
                      ? `${SLICE_DATA[activeSlice].share} findings`
                      : "Total findings"}
                  </Text>
                </Box>
              </Box>
    </>
  );
}
