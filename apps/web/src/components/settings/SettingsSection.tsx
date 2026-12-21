"use client";

import type { ReactNode } from "react";
import { Box, Text, Title } from "@mantine/core";

/** One titled block on the settings page. */
export function SettingsSection({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <Box
      component="section"
      id={id}
      aria-labelledby={`${id}-title`}
      p={{ base: "md", sm: "lg" }}
      style={{ border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-md)", backgroundColor: "var(--surface-card)", scrollMarginTop: "var(--space-6)" }}
    >
      <Title id={`${id}-title`} order={2} style={{ fontSize: "var(--type-h4)", fontWeight: 700, color: "var(--text-primary)" }}>
        {title}
      </Title>
      <Text size="sm" c="dimmed" mt="var(--space-1)" mb="md">
        {description}
      </Text>
      {children}
    </Box>
  );
}
