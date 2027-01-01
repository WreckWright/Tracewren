import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../app/jobs/lifecycle/route";
import { MAX_RUNS, runLifecycleJob } from "./lifecycle-job";

const SECRET = "s".repeat(48);
const answer = (more: boolean, status = 200) => new Response(JSON.stringify({ has_more_backlog: more }), { status });

describe("hourly lifecycle job", () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("CRON_HMAC_SECRET", SECRET);
    vi.stubEnv("API_URL", "https://api.internal/api/");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("signs the exact request the API checks", async () => {
    fetchMock.mockResolvedValueOnce(answer(false));
    expect(await runLifecycleJob()).toEqual({ runs: 1, backlog: false });
    const [url, init] = fetchMock.mock.calls[0];
    const headers = init?.headers as Record<string, string>;
    expect(url).toBe("https://api.internal/api/cron/lifecycle-evaluate");
    expect(headers["X-Cron-Signature"]).toBe(`sha256=${createHmac("sha256", SECRET).update(`${headers["X-Cron-Timestamp"]}.${init?.body}`).digest("hex")}`);
  });

  it("continues while work is left, up to its limit", async () => {
    fetchMock.mockImplementation(async () => answer(true));
    expect(await runLifecycleJob()).toEqual({ runs: MAX_RUNS, backlog: true });
    expect(fetchMock).toHaveBeenCalledTimes(MAX_RUNS);
  });

  it("fails loudly when the API refuses or a setting is missing", async () => {
    fetchMock.mockResolvedValueOnce(answer(false, 401));
    await expect(runLifecycleJob()).rejects.toThrow("HTTP 401");
    vi.stubEnv("CRON_HMAC_SECRET", "");
    await expect(runLifecycleJob()).rejects.toThrow("CRON_HMAC_SECRET");
  });

  it("does not exist outside Vercel, where nothing keeps the route private", async () => {
    vi.stubEnv("VERCEL", "");
    expect((await POST(new Request("http://localhost/jobs/lifecycle", { method: "POST" }))).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
