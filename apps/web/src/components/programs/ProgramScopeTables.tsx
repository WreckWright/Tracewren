"use client";

import { Box, Stack, Table, Text } from "@mantine/core";

export interface ProgramScopeTablesProps {
  inScope: string[];
  outOfScope: string[];
}

function ScopeTable({ caption, rows, empty }: { caption: string; rows: string[]; empty: string }) {
  return (
    <Box>
      <Text size="xs" fw={700} tt="uppercase" c="dimmed" mb="var(--space-1-5)" style={{ letterSpacing: "var(--tracking-label)" }}>
        {caption}
      </Text>
      {rows.length === 0 ? (
        <Text size="sm" c="dimmed">{empty}</Text>
      ) : (
        <Table
          withTableBorder
          verticalSpacing={6}
          horizontalSpacing="sm"
          styles={{ table: { borderColor: "var(--border-subtle)" }, td: { borderColor: "var(--border-subtle)" } }}
        >
          <Table.Caption style={{ captionSide: "top", textAlign: "left", position: "absolute", left: -9999 }}>{caption}</Table.Caption>
          <Table.Tbody>
            {rows.map((asset) => (
              <Table.Tr key={asset}>
                <Table.Td style={{ fontFamily: "var(--font-mono)", fontSize: "var(--type-small)", wordBreak: "break-all", color: "var(--text-primary)" }}>
                  {asset}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Box>
  );
}

/** FR-2.4: the program's structured IN_SCOPE and OUT_OF_SCOPE asset tables, exactly as the owner set them. */
export function ProgramScopeTables({ inScope, outOfScope }: ProgramScopeTablesProps) {
  return (
    <Stack gap="md">
      <ScopeTable caption="In scope" rows={inScope} empty="The program has not listed in-scope assets yet. Ask before testing." />
      <ScopeTable caption="Out of scope" rows={outOfScope} empty="Nothing is listed as out of scope." />
    </Stack>
  );
}
