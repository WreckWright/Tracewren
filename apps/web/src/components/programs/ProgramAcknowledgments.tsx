import { Card, Text } from "@mantine/core";

/**
 * Target of the signed security.txt `Acknowledgments:` directive (FR-2.1): `/programs/<slug>#acknowledgments`.
 * The platform does not yet record researcher credits, so the list is honestly empty.
 */
export function ProgramAcknowledgments({ organizationName }: { organizationName: string }) {
  return (
    <Card
      id="acknowledgments"
      p="lg"
      radius="md"
      mt="lg"
      data-testid="program-acknowledgments"
      style={{ backgroundColor: "var(--surface-card)", border: "1px solid var(--border-contrast)", scrollMarginTop: 96 }}
    >
      <Text component="h2" fw={700} mb={4} style={{ color: "var(--text-primary)", fontSize: "var(--type-h4, 1rem)" }}>
        Acknowledgments
      </Text>
      <Text size="sm" c="dimmed">
        Researchers that {organizationName} publicly thanks for valid reports are listed here. No one has been listed yet.
      </Text>
    </Card>
  );
}
