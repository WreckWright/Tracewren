import { afterEach, expect, it, vi } from "vitest";
import { onRequestError } from "./instrumentation";

const context = { routerKind: "App Router", routePath: "/programs/[slug]", routeType: "render", renderSource: "server-rendering", revalidateReason: undefined, renderType: "dynamic" } as const;
const request = { path: "/programs/acme?token=private", method: "GET", headers: {} };

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("reports the route and reference of a server error, not its message or address", async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("CRON_HMAC_SECRET", "s".repeat(40));
  vi.stubEnv("API_URL", "https://api.internal");
  await onRequestError(Object.assign(new Error("typed by a visitor"), { digest: "42" }), request, context);
  expect(fetchMock.mock.calls[0][0]).toBe("https://api.internal/api/internal/web-error");
  expect(fetchMock.mock.calls[0][1]?.body).toBe(JSON.stringify({ route: "/programs/[slug]", type: "render", digest: "42" }));
});

it("never fails the page when the report cannot be sent", async () => {
  vi.spyOn(console, "error").mockReturnValue();
  vi.stubEnv("CRON_HMAC_SECRET", "");
  await expect(onRequestError(new Error("x"), request, context)).resolves.toBeUndefined();
});
