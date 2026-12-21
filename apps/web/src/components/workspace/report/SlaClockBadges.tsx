"use client";

import { Badge, Group, Tooltip } from "@mantine/core";
import { useEffect, useState } from "react";
import type { ReportItem } from "../types";
import { runningClocks } from "@/lib/report-deadlines";

export interface SlaClockBadgesProps {
  report: Pick<ReportItem, "state" | "slaTriageDue" | "slaRemediationDue" | "infoTimeoutDue" | "retestTimeoutDue" | "capacityDeadlinePaused">;
  size?: "xs" | "sm";
}

/** Live countdowns for the report's running deadlines; re-renders each minute. */
export function SlaClockBadges({ report, size = "sm" }: SlaClockBadgesProps) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const clocks = runningClocks(report, now);
  if (clocks.length === 0 && !report.capacityDeadlinePaused) return null;
  return (
    <Group gap="var(--space-1-5)" wrap="wrap" data-testid="sla-clocks">
      {clocks.map((c) => (
        <Tooltip key={c.kind} label={`Due ${new Date(c.dueAt).toLocaleString()}`} withArrow>
          <Badge size={size} variant="light" color={c.overdue ? "red" : c.dueSoon ? "orange" : "gray"} radius="sm">
            {c.text}
          </Badge>
        </Tooltip>
      ))}
      {report.capacityDeadlinePaused && (
        <Tooltip label="Deadlines are paused while the organization is at its storage limit." withArrow>
          <Badge size={size} variant="outline" color="gray" radius="sm">
            Deadlines paused
          </Badge>
        </Tooltip>
      )}
    </Group>
  );
}
