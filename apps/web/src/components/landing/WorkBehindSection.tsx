"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useMediaQuery } from "@mantine/hooks";
import { WorkBehindProgress } from "./work-behind/WorkBehindProgress";
import { WorkBehindDonut } from "./work-behind/WorkBehindDonut";
import { WorkBehindLegend } from "./work-behind/WorkBehindLegend";
import { WorkBehindSliceCards } from "./work-behind/WorkBehindSliceCards";
import { WorkBehindSupportCards } from "./work-behind/WorkBehindSupportCards";
import { Box, Container, Paper, Text, Title } from "@mantine/core";


export function WorkBehindSection() {
  const [activeSlice, setActiveSlice] = useState<string | null>(null);
  const [activeProgressTooltip, setActiveProgressTooltip] = useState<number | null>(null);
  const isMobile = useMediaQuery("(max-width: 47.99em)");

  // Mobile & Outside Interaction Listener:
  // Single click opens, double click or clicking anywhere else closes it.
  useEffect(() => {
    const handleOutsideInteraction = (event: MouseEvent | TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      // If clicked inside any interactive slice, legend item, progress bar, or tooltip popover, do not dismiss here
      if (
        target.closest("[data-slice-trigger]") ||
        target.closest("[data-legend-trigger]") ||
        target.closest("[data-pill-trigger]") ||
        target.closest("[data-progress-trigger]") ||
        target.closest(".mantine-Tooltip-tooltip")
      ) {
        return;
      }

      // Clicked anywhere else: dismiss all active tooltips & active slice
      setActiveSlice(null);
      setActiveProgressTooltip(null);
    };

    document.addEventListener("click", handleOutsideInteraction);
    document.addEventListener("touchend", handleOutsideInteraction, { passive: true });

    return () => {
      document.removeEventListener("click", handleOutsideInteraction);
      document.removeEventListener("touchend", handleOutsideInteraction);
    };
  }, []);
  return (
    <Box
      component="section"
      id="work-behind-section"
      aria-labelledby="work-behind-heading"
      style={{
        width: "100%",
        backgroundColor: "var(--section-alt-bg, #F4EFE6)",
        color: "var(--text-primary)",
        borderTop: "1px solid var(--section-alt-border, #E8E3D8)",
        borderBottom: "1px solid var(--section-alt-border, #E8E3D8)",
        paddingTop: "clamp(3.5rem, 5.5vw, 5rem)",
        paddingBottom: "clamp(4rem, 6vw, 5.5rem)",
        transition: "background-color 200ms ease, border-color 200ms ease",
      }}
    >
      <Container
        size="1600px"
        px={{ base: "md", md: "xl" }}
        style={{ maxWidth: "1600px", width: "100%" }}
      >
        {/* Section Top Header: Headline + Explore Platform Link */}
        <Box
          mb={{ base: "xl", md: 36 }}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            flexWrap: "wrap",
            gap: "1rem",
            width: "100%",
          }}
        >
          <Title
            id="work-behind-heading"
            order={2}
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "clamp(1.5rem, 3vw, 2.1rem)",
              fontWeight: 800,
              letterSpacing: "-0.03em",
              color: "var(--text-primary)",
              margin: 0,
              lineHeight: 1.15,
            }}
          >
            See the work behind every outcome.
          </Title>

          <Link
            href="/platform"
            className="link-accent touch-link"
            style={{
              color: "var(--link-accent, #0B2E22)",
            }}
          >
            <span style={{ color: "var(--link-accent, #0B2E22)" }}>
              Explore the platform
            </span>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </Link>
        </Box>

        {/* 1. Main Report Progress Card (Bar Graph + Pie Chart with Standardized Card Padding) */}
        <Paper
          className="standard-card-padding"
          withBorder
          style={{
            padding: "clamp(12px, 2.5vw, 16px) clamp(10px, 2.5vw, 16px) 12px clamp(10px, 2.5vw, 16px)",
            borderRadius: "12px",
            backgroundColor: "var(--surface-card, #FFFFFF)",
            borderColor: "var(--border-subtle, #E5E2DA)",
            boxShadow:
              "0 4px 20px -4px rgba(24, 28, 25, 0.06), 0 1px 3px rgba(24, 28, 25, 0.03)",
            marginBottom: "2rem",
            overflow: "hidden",
            width: "100%",
          }}
        >
          {/* Card Top Title Bar */}
          <Box
            pb="md"
            mb="lg"
            style={{
              borderBottom: "1px solid var(--border-subtle, #E5E2DA)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
            }}
          >
            <Box>
              <Text
                fw={700}
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: "1.1rem",
                  color: "var(--text-primary)",
                  letterSpacing: "-0.015em",
                }}
              >
                Report progress
              </Text>
              <Text
                size="xs"
                style={{ color: "var(--text-muted)", marginTop: "2px" }}
              >
                Illustrative workspace · Sample data
              </Text>
            </Box>

            {/* Chip with Pixel-Perfect Optical Center Alignment */}
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "3px 10px",
                borderRadius: "6px",
                fontSize: "0.72rem",
                fontWeight: 600,
                lineHeight: 1,
                backgroundColor: "var(--card-icon-bg, rgba(11, 46, 34, 0.07))",
                border:
                  "1px solid var(--card-icon-border, rgba(11, 46, 34, 0.12))",
                color: "var(--card-icon-color, #0B2E22)",
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  backgroundColor: "#10B981",
                  flexShrink: 0,
                  display: "inline-block",
                }}
                aria-hidden="true"
              />
              <span
                style={{
                  display: "inline-block",
                  lineHeight: 1,
                  transform: "translateY(0.5px)",
                }}
              >
                Live evaluation telemetry
              </span>
            </span>
          </Box>

          {/* Two-Column Analytics Layout: Bar Graph + Vertical Line + Pie Chart */}
          <Box
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "stretch",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "1.5rem",
              width: "100%",
            }}
          >
            {/* Column 1: Bar Graph (Lifecycle Milestones) */}
            <WorkBehindProgress activeProgressTooltip={activeProgressTooltip} setActiveProgressTooltip={setActiveProgressTooltip} isMobile={isMobile} />

            {/* Vertical HR Line (Desktop) */}
            <Box
              visibleFrom="md"
              style={{
                width: "1px",
                backgroundColor: "var(--border-subtle, #E5E2DA)",
                margin: "0 1.5rem",
                alignSelf: "stretch",
                flexShrink: 0,
              }}
            />

            {/* Horizontal HR Line (Mobile fallback) */}
            <Box
              hiddenFrom="md"
              style={{
                width: "100%",
                height: "1px",
                backgroundColor: "var(--border-subtle, #E5E2DA)",
                margin: "1.25rem 0",
              }}
            />

            {/* Column 2: Pie / Donut Chart Graph with Per-Slice Concise Tooltips */}
            <Box
              style={{
                flex: "1 1 300px",
                minWidth: 0,
                maxWidth: "100%",
                width: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                size="sm"
                fw={600}
                style={{
                  color: "var(--text-secondary)",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  fontSize: "0.74rem",
                  alignSelf: "flex-start",
                  marginBottom: "0.6rem",
                }}
              >
                Findings by Verification Status
              </Text>

              {/* Dynamic Designed Status Pill (Updates with exact concise data per hovered slice) */}
              <WorkBehindDonut activeSlice={activeSlice} setActiveSlice={setActiveSlice} />

              {/* Vector SVG Donut Chart with Independent Interactive Slices */}
              <WorkBehindLegend activeSlice={activeSlice} setActiveSlice={setActiveSlice} />

              {/* Chart Legend with Concise Designed Tooltips and Responsive Grid */}
              <WorkBehindSliceCards activeSlice={activeSlice} setActiveSlice={setActiveSlice} isMobile={isMobile} />
            </Box>
          </Box>
        </Paper>

        {/* 2. Three Supporting Sub-Cards (Program Scope, Report Evidence, Verification Record) */}
        <WorkBehindSupportCards />
      </Container>
    </Box>
  );
}
