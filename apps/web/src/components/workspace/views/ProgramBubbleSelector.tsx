"use client";

import React from "react";
import { Box, Group, Text } from "@mantine/core";
import { ProgramItem, ReportItem } from "../types";

interface ProgramBubbleSelectorProps {
  programsList: ProgramItem[];
  reportsList: ReportItem[];
  selectedProgramSlug: string;
  onSelectProgram: (slug: string) => void;
}

interface ProgramAccent {
  bg: string;
  fg: string;
  border: string;
}

const ACCENT_PALETTE: ProgramAccent[] = [
  { bg: "rgba(74, 157, 147, 0.16)", fg: "#4A9D93", border: "rgba(74, 157, 147, 0.36)" },
  { bg: "rgba(249, 126, 109, 0.16)", fg: "#F97E6D", border: "rgba(249, 126, 109, 0.36)" },
  { bg: "rgba(144, 171, 134, 0.18)", fg: "#90AB86", border: "rgba(144, 171, 134, 0.38)" },
  { bg: "rgba(250, 195, 144, 0.24)", fg: "#C47A2C", border: "rgba(250, 195, 144, 0.48)" },
  { bg: "rgba(161, 72, 61, 0.14)", fg: "#A1483D", border: "rgba(161, 72, 61, 0.34)" },
];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function getProgramAccent(name: string): ProgramAccent {
  const idx = hashString(name.toLowerCase()) % ACCENT_PALETTE.length;
  return ACCENT_PALETTE[idx];
}

/**
 * Renders a crisp vector SVG icon derived deterministically from the program's name/slug.
 */
function ProgramDerivedIcon({
  name,
  slug,
  size = 14,
}: {
  name: string;
  slug: string;
  size?: number;
}) {
  const key = `${name} ${slug}`.toLowerCase();

  if (/(api|core|backend|server|gateway|service|rpc)/.test(key)) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="4 17 10 11 4 5" />
        <line x1="12" y1="19" x2="20" y2="19" />
      </svg>
    );
  }

  if (/(cloud|infra|k8s|docker|cluster|aws|gcp|devops)/.test(key)) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
      </svg>
    );
  }

  if (/(web|portal|app|frontend|site|domain)/.test(key)) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <line x1="2" y1="12" x2="22" y2="12" />
        <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
      </svg>
    );
  }

  if (/(auth|iam|sso|key|vault|secret|token|login)/.test(key)) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="7.5" cy="15.5" r="5.5" />
        <path d="m21 2-9.6 9.6" />
        <path d="m15.5 7.5 3 3L22 7l-3-3" />
      </svg>
    );
  }

  if (/(mobile|ios|android|phone)/.test(key)) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
        <path d="M12 18h.01" />
      </svg>
    );
  }

  if (/(data|db|sql|store|ledger|pay|fin)/.test(key)) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <ellipse cx="12" cy="5" rx="9" ry="3" />
        <path d="M3 5v14a9 3 0 0 0 18 0V5" />
        <path d="M3 12a9 3 0 0 0 18 0" />
      </svg>
    );
  }

  // Deterministic fallback icon rotation based on program name hash
  const variant = hashString(key) % 3;
  if (variant === 0) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    );
  }
  if (variant === 1) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polygon points="12 2 2 7 12 12 22 7 12 2" />
        <polyline points="2 17 12 22 22 17" />
        <polyline points="2 12 12 17 22 12" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="7" height="7" x="3" y="3" rx="1" />
      <rect width="7" height="7" x="14" y="3" rx="1" />
      <rect width="7" height="7" x="14" y="14" rx="1" />
      <rect width="7" height="7" x="3" y="14" rx="1" />
    </svg>
  );
}

/**
 * Tactile bubble selector for filtering report threads by program.
 */
export function ProgramBubbleSelector({
  programsList,
  reportsList,
  selectedProgramSlug,
  onSelectProgram,
}: ProgramBubbleSelectorProps) {
  const isAllActive = selectedProgramSlug === "all";

  return (
    <Group gap={8} wrap="wrap" align="center">
      {/* All Programs Bubble */}
      <button
        type="button"
        onClick={() => onSelectProgram("all")}
        aria-pressed={isAllActive}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "8px",
          padding: "5px 12px 5px 6px",
          minHeight: "36px",
          borderRadius: "999px",
          cursor: "pointer",
          backgroundColor: isAllActive
            ? "var(--color-primary)"
            : "var(--surface-subtle)",
          color: isAllActive ? "#FFFFFF" : "var(--text-primary)",
          border: isAllActive
            ? "1px solid var(--color-primary)"
            : "1px solid var(--border-subtle)",
          boxShadow: isAllActive
            ? "0 2px 8px rgba(11, 46, 34, 0.22)"
            : "none",
          transition: "all 140ms ease",
        }}
      >
        <Box
          style={{
            width: 24,
            height: 24,
            borderRadius: "999px",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: isAllActive
              ? "rgba(255, 255, 255, 0.18)"
              : "var(--surface-card)",
            color: isAllActive ? "#FFFFFF" : "var(--text-secondary)",
          }}
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect width="7" height="7" x="3" y="3" rx="1" />
            <rect width="7" height="7" x="14" y="3" rx="1" />
            <rect width="7" height="7" x="14" y="14" rx="1" />
            <rect width="7" height="7" x="3" y="14" rx="1" />
          </svg>
        </Box>
        <Text size="xs" fw={700} style={{ color: "inherit" }}>
          All
        </Text>
        <Text
          size="11px"
          fw={700}
          style={{
            padding: "1px 6px",
            borderRadius: "999px",
            backgroundColor: isAllActive
              ? "rgba(255, 255, 255, 0.18)"
              : "var(--surface-card)",
            color: isAllActive ? "#FFFFFF" : "var(--text-muted)",
          }}
        >
          {reportsList.length}
        </Text>
      </button>

      {/* Per-Program Bubbles with Derived Icon */}
      {programsList.map((prog) => {
        const isActive = selectedProgramSlug === prog.slug;
        const count = reportsList.filter((r) => r.programSlug === prog.slug).length;
        const accent = getProgramAccent(prog.name || prog.slug);

        return (
          <button
            key={prog.slug}
            type="button"
            onClick={() => onSelectProgram(prog.slug)}
            aria-pressed={isActive}
            title={`${prog.name} (${count} reports)`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "5px 12px 5px 6px",
              minHeight: "36px",
              maxWidth: "100%",
              borderRadius: "999px",
              cursor: "pointer",
              backgroundColor: isActive
                ? "var(--color-primary)"
                : "var(--surface-subtle)",
              color: isActive ? "#FFFFFF" : "var(--text-primary)",
              border: isActive
                ? "1px solid var(--color-primary)"
                : "1px solid var(--border-subtle)",
              boxShadow: isActive
                ? "0 2px 8px rgba(11, 46, 34, 0.22)"
                : "none",
              transition: "all 140ms ease",
            }}
          >
            <Box
              style={{
                width: 24,
                height: 24,
                borderRadius: "999px",
                flexShrink: 0,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: isActive
                  ? "rgba(255, 255, 255, 0.18)"
                  : accent.bg,
                border: isActive ? "none" : `1px solid ${accent.border}`,
                color: isActive ? "#FFFFFF" : accent.fg,
              }}
            >
              <ProgramDerivedIcon name={prog.name} slug={prog.slug} size={13} />
            </Box>
            <Text
              size="xs"
              fw={isActive ? 700 : 600}
              truncate
              style={{ color: "inherit", maxWidth: "130px" }}
            >
              {prog.name}
            </Text>
            <Text
              size="11px"
              fw={700}
              style={{
                padding: "1px 6px",
                borderRadius: "999px",
                backgroundColor: isActive
                  ? "rgba(255, 255, 255, 0.18)"
                  : "var(--surface-card)",
                color: isActive ? "#FFFFFF" : "var(--text-muted)",
              }}
            >
              {count}
            </Text>
          </button>
        );
      })}
    </Group>
  );
}
