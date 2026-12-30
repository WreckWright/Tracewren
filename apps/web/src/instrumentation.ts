import type { Instrumentation } from "next";

/** Tells the API about an error on the website's server, so that it reaches the same alerts (DEC-056). Never the message or the address: both can quote a visitor. */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME === "edge") return;
  try {
    const { postSigned } = await import("./lib/signed-api");
    const digest = typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : undefined;
    await postSigned("/api/internal/web-error", { route: context.routePath, type: context.routeType, digest }, 5000);
  } catch {
    console.error("Error report not delivered");
  }
};
