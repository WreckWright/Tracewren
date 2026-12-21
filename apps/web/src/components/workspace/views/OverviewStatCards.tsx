"use client";

import React from "react";
import { Box, Group, Paper, SimpleGrid, Text } from "@mantine/core";

interface OverviewStatCardsProps {
  openReportsCount: number;
  totalReportsCount: number;
  retestCount: number;
  criticalHighCount: number;
  programsCount: number;
  totalDefenders: number;
  onNavigate: (view: "reports" | "programs" | "triage-members") => void;
}

function ChevronRight() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--text-muted)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

export const OverviewStatCards: React.FC<OverviewStatCardsProps> = ({
  openReportsCount,
  totalReportsCount,
  retestCount,
  criticalHighCount,
  programsCount,
  totalDefenders,
  onNavigate,
}) => {
  const cards = [
    {
      title: "Open Reports",
      sublabel: "Active in queue",
      value: openReportsCount,
      unit: openReportsCount === 1 ? "report" : "reports",
      footer:
        retestCount > 0
          ? `${retestCount} retest pending · ${totalReportsCount} total`
          : `${totalReportsCount} total submitted`,
      accentColor: "var(--accent-teal)",
      footerColor: retestCount > 0 ? "var(--accent-terracotta)" : "var(--text-muted)",
      onClick: () => onNavigate("reports"),
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
      ),
    },
    {
      title: "Critical & High",
      sublabel: "Priority triage",
      value: criticalHighCount,
      unit: criticalHighCount === 1 ? "finding" : "findings",
      footer: criticalHighCount > 0 ? "Requires immediate triage" : "No critical backlog",
      accentColor: "var(--accent-coral)",
      footerColor: criticalHighCount > 0 ? "var(--accent-coral-text)" : "var(--accent-sage-text)",
      onClick: () => onNavigate("reports"),
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      ),
    },
    {
      title: "Active Programs",
      sublabel: "Hosted disclosure scopes",
      value: programsCount,
      unit: programsCount === 1 ? "scope" : "scopes",
      footer: "RFC 9116 policy active",
      accentColor: "var(--accent-sage)",
      footerColor: "var(--accent-teal-text)",
      onClick: () => onNavigate("programs"),
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      ),
    },
    {
      title: "Triage Defenders",
      sublabel: "Verified team keys",
      value: totalDefenders,
      unit: totalDefenders === 1 ? "defender" : "defenders",
      footer: "Curve25519 encryption ready",
      accentColor: "var(--cvss-medium)",
      footerColor: "var(--accent-sage-text)",
      onClick: () => onNavigate("triage-members"),
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
        </svg>
      ),
    },
  ];

  return (
    <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="md">
      {cards.map((card) => (
        <Paper
          key={card.title}
          component="button"
          type="button"
          onClick={card.onClick}
          p="lg"
          radius="lg"
          style={{
            textAlign: "left",
            backgroundColor: "var(--surface-card)",
            border: "1px solid var(--border-subtle)",
            boxShadow: "var(--shadow-card)",
            cursor: "pointer",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 14,
            transition: "border-color 150ms ease, box-shadow 150ms ease",
          }}
        >
          <Box>
            <Group justify="space-between" align="center" mb={14} wrap="nowrap">
              <Group gap={8} align="center" wrap="nowrap" style={{ minWidth: 0 }}>
                <Box style={{ color: card.accentColor, display: "flex", alignItems: "center", flexShrink: 0 }}>
                  {card.icon}
                </Box>
                <Text size="sm" fw={700} truncate style={{ color: "var(--text-primary)" }}>
                  {card.title}
                </Text>
              </Group>
              <ChevronRight />
            </Group>

            <Text size="xs" c="dimmed" mb={4}>
              {card.sublabel}
            </Text>

            <Group gap={6} align="baseline">
              <Text
                style={{
                  fontSize: "2rem",
                  fontWeight: 800,
                  lineHeight: 1.1,
                  color: "var(--text-primary)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {card.value}
              </Text>
              <Text size="xs" fw={600} c="dimmed">
                {card.unit}
              </Text>
            </Group>
          </Box>

          <Box pt="sm" style={{ borderTop: "1px solid var(--border-subtle)" }}>
            <Text size="xs" fw={600} truncate style={{ color: card.footerColor }}>
              {card.footer}
            </Text>
          </Box>
        </Paper>
      ))}
    </SimpleGrid>
  );
};
