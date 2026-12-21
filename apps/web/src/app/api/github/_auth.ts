import { NextRequest, NextResponse } from "next/server";

export const REPO_SLUG_REGEX = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
export const COMMIT_SHA_REGEX = /^[0-9a-fA-F]{6,40}$/;
export const BRANCH_NAME_REGEX = /^[A-Za-z0-9._/-]{1,128}$/;
export const GITHUB_ORG_REGEX = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const SESSION_TOKEN_REGEX = /^[a-f0-9]{64}$/i;

export function getApiBaseOrigin(): string {
  const configured = process.env.API_URL?.trim();
  if (!configured) {
    return "http://127.0.0.1:3001";
  }
  return configured.replace(/\/api\/:path\*$/, "").replace(/\/api\/?$/, "").replace(/\/+$/, "");
}

export function normalizeSafeRepo(rawRepo: unknown): string | null {
  if (typeof rawRepo !== "string") return null;
  const cleaned = rawRepo
    .trim()
    .replace(/^https?:\/\/github\.com\//, "")
    .replace(/\.git$/, "");
  if (!REPO_SLUG_REGEX.test(cleaned) || cleaned.includes("..")) {
    return null;
  }
  return cleaned;
}

export function normalizeSafeBranch(rawBranch: unknown, fallback = "main"): string | null {
  if (rawBranch === undefined || rawBranch === null || rawBranch === "") {
    return fallback;
  }
  if (typeof rawBranch !== "string") return null;
  const cleaned = rawBranch.trim() || fallback;
  if (
    !BRANCH_NAME_REGEX.test(cleaned) ||
    cleaned.includes("..") ||
    cleaned.includes("//") ||
    cleaned.startsWith("/") ||
    cleaned.endsWith("/")
  ) {
    return null;
  }
  return cleaned;
}

export function normalizeSafeSha(rawSha: unknown): string | null {
  if (typeof rawSha !== "string") return null;
  const cleaned = rawSha.trim();
  return COMMIT_SHA_REGEX.test(cleaned) ? cleaned : null;
}

export function normalizeSafeOrg(rawOrg: unknown): string | null {
  if (typeof rawOrg !== "string") return null;
  const cleaned = rawOrg.trim();
  return GITHUB_ORG_REGEX.test(cleaned) ? cleaned : null;
}

/**
 * Verifies an active authenticated Caulvyn session cookie against the backend API before
 * proxying any GitHub request. Fails closed with 401 when unauthenticated or invalid.
 */
export async function requireAuthenticatedSession(req: NextRequest): Promise<NextResponse | null> {
  const cookieToken = req.cookies.get("caulvyn_session")?.value?.trim();
  const authHeader = req.headers.get("authorization");
  const bearerToken =
    typeof authHeader === "string" && /^bearer\s+/i.test(authHeader)
      ? authHeader.replace(/^bearer\s+/i, "").trim()
      : "";

  const token = bearerToken || cookieToken || "";
  if (!SESSION_TOKEN_REGEX.test(token)) {
    return NextResponse.json(
      { ok: false, verified: false, error: "Authentication session is required." },
      { status: 401 },
    );
  }

  try {
    const meRes = await fetch(`${getApiBaseOrigin()}/api/auth/me`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!meRes.ok) {
      return NextResponse.json(
        { ok: false, verified: false, error: "Invalid or expired authentication session." },
        { status: 401 },
      );
    }
    return null;
  } catch {
    return NextResponse.json(
      { ok: false, verified: false, error: "Unable to verify authentication session." },
      { status: 401 },
    );
  }
}
