import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_TOKEN_REGEX = /^[a-f0-9]{64}$/i;

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Allow public workspace registration route without an existing session
  if (pathname === "/workspace/new" || pathname.startsWith("/workspace/new/")) {
    return NextResponse.next();
  }

  const sessionToken = request.cookies.get("caulvyn_session")?.value?.trim() || "";
  const isValidFormat = SESSION_TOKEN_REGEX.test(sessionToken);

  if (!isValidFormat) {
    if (pathname.startsWith("/api/github")) {
      return NextResponse.json(
        { ok: false, verified: false, error: "Authentication session is required." },
        { status: 401 },
      );
    }
    const loginUrl = new URL("/auth/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/workspace",
    "/workspace/:path*",
    "/onboarding",
    "/onboarding/:path*",
    "/api/github/:path*",
  ],
};
