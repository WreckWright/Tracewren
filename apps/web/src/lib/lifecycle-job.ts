import { postSigned } from "./signed-api";

/** One run handles a limited amount of work, so a few follow. What is left waits for the next hour. */
export const MAX_RUNS = 4;

/**
 * Calls the API's lifecycle endpoint, the same request that .github/workflows/lifecycle-cron.yml sends.
 * Throws when a run fails, so the schedule's history shows it.
 */
export async function runLifecycleJob(): Promise<{ runs: number; backlog: boolean }> {
  for (let runs = 1; ; runs++) {
    const res = await postSigned("/api/cron/lifecycle-evaluate", {}, 25_000);
    if (!res.ok) throw new Error(`The lifecycle run failed (HTTP ${res.status}).`);
    const backlog = ((await res.json()) as { has_more_backlog?: boolean }).has_more_backlog === true;
    if (!backlog || runs >= MAX_RUNS) return { runs, backlog };
  }
}
