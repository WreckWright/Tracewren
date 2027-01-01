import { createHmac } from "node:crypto";

/** Calls an internal API endpoint with the signature of SRS Section 2.6. For server code only. */
export async function postSigned(path: string, payload: object, timeoutMs: number): Promise<Response> {
  const secret = process.env.CRON_HMAC_SECRET;
  const api = process.env.API_URL?.trim().replace(/\/+$/, "").replace(/\/api$/, "");
  if (!secret || !api) throw new Error("CRON_HMAC_SECRET and API_URL must be set.");
  const body = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return fetch(`${api}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Cron-Timestamp": timestamp, "X-Cron-Signature": `sha256=${signature}` },
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
}
