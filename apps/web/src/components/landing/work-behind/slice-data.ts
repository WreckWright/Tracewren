/** Demo figures shown in the work-behind section. */
export const SLICE_DATA: Record<
  string,
  { label: string; color: string; count: string; share: string; detail: string }
> = {
  verified: {
    label: "VERIFIED FIX",
    color: "#10B981",
    count: "27",
    share: "54%",
    detail: "Researcher confirmed",
  },
  pending: {
    label: "RETEST PENDING",
    color: "#F59E0B",
    count: "13",
    share: "26%",
    detail: "Awaiting confirmation",
  },
  deployed: {
    label: "FIX DEPLOYED",
    color: "#0284C7",
    count: "6",
    share: "12%",
    detail: "Production release v0.8.4",
  },
  triaged: {
    label: "UNDER TRIAGE",
    color: "#64748B",
    count: "4",
    share: "8%",
    detail: "Scope & severity review",
  },
};
