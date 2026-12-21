/**
 * The remediation panel mirrors the report's server state (SRS FR-6.1 / FR-7). It never infers the
 * lifecycle from the latest remediation record, which can lag or lead the report state.
 */
export type RemediationPanelState = "NOT_READY" | "ACCEPTED" | "FIX_PROPOSED" | "RETEST_PENDING" | "VERIFIED" | "CLOSED";

export function remediationPanelStateFor(reportState: string): RemediationPanelState {
  switch (reportState) {
    case "ACCEPTED":
    case "FIX_PROPOSED":
    case "RETEST_PENDING":
      return reportState;
    case "VERIFIED_INTERNAL":
    case "VERIFIED_RESEARCHER":
      return "VERIFIED";
    case "NEW":
    case "TRIAGING":
    case "NEED_MORE_INFO":
      return "NOT_READY";
    default:
      return "CLOSED";
  }
}

export const REMEDIATION_PANEL_LABEL: Record<RemediationPanelState, string> = {
  NOT_READY: "Not accepted yet",
  ACCEPTED: "Accepted",
  FIX_PROPOSED: "Fix proposed",
  RETEST_PENDING: "Retest pending",
  VERIFIED: "Verified",
  CLOSED: "Closed",
};
