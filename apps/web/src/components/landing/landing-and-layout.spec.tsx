import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithMantine } from "@/test-utils";
import { mockRedirect } from "../../../vitest.setup";
import HomePage from "@/app/page";
import RootLayout, { metadata } from "@/app/layout";
import NotFoundPage from "@/app/not-found";
import CvssPage from "@/app/cvss/page";
import AuthRegisterRedirect from "@/app/auth/register/page";
import LoginRedirect from "@/app/login/page";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { setCachedAuthUser } from "@/lib/auth-session-cache";
import { VideoGuideSection } from "@/components/landing/VideoGuideSection";
import { WorkBehindSection } from "@/components/landing/WorkBehindSection";
import { CheckpointSection } from "@/components/landing/CheckpointSection";
import { BothSidesSection } from "@/components/landing/BothSidesSection";
import { CvssShowcaseSection } from "@/components/landing/CvssShowcaseSection";
import { HeroSection } from "@/components/landing/HeroSection";
import { ToolsetSection } from "@/components/landing/ToolsetSection";
import { EvidenceBannerSection } from "@/components/landing/EvidenceBannerSection";
import { CtaBannerSection } from "@/components/landing/CtaBannerSection";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-nonce": "TEST_NONCE_AAAAAAAAAA==" }),
}));

function findElement(node: unknown, predicate: (el: React.ReactElement) => boolean): React.ReactElement | null {
  if (!React.isValidElement(node)) return Array.isArray(node) ? node.map((n) => findElement(n, predicate)).find(Boolean) ?? null : null;
  if (predicate(node)) return node;
  return findElement((node.props as { children?: unknown }).children, predicate);
}

describe("Landing pages, layout & redirect routes DOM coverage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("renders RootLayout, metadata, HomePage, NotFoundPage, CvssPage, and redirect pages", async () => {
    expect(metadata.title).toBeTruthy();

    // RootLayout reads the per-request CSP nonce and gives it to the inline color-scheme script (NFR-05).
    const layoutEl = await RootLayout({ children: <div data-testid="child">Hello</div> });
    expect(layoutEl).toBeTruthy();
    const script = findElement(layoutEl, (el) => (el.props as { nonce?: string }).nonce !== undefined);
    expect((script?.props as { nonce?: string })?.nonce).toBe("TEST_NONCE_AAAAAAAAAA==");

    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 401 }));
    const { unmount } = renderWithMantine(<HomePage />);
    expect(document.body.textContent?.length).toBeGreaterThan(100);
    unmount();

    const nf = renderWithMantine(<NotFoundPage />);
    expect(nf.container.textContent).toContain("404");
    nf.unmount();

    const cv = renderWithMantine(<CvssPage />);
    expect(cv.container.textContent).toContain("CVSS");
    cv.unmount();

    AuthRegisterRedirect();
    expect(mockRedirect).toHaveBeenCalledWith("/workspace/new");
    LoginRedirect();
    expect(mockRedirect).toHaveBeenCalledWith("/auth/login");
  });

  it("covers BrandLogo, Footer, ThemeToggle (with and without startViewTransition), and Navbar auth states", async () => {
    const b1 = renderWithMantine(<BrandLogo size="sm" />);
    const b2 = renderWithMantine(<BrandLogo size="lg" />);
    b1.unmount();
    b2.unmount();

    const f = renderWithMantine(<Footer />);
    expect(f.container.textContent).toContain("2026");
    f.unmount();

    // ThemeToggle without startViewTransition (+ hover/press events)
    const t1 = renderWithMantine(<ThemeToggle />);
    const btn1 = screen.getByRole("button");
    fireEvent.mouseEnter(btn1);
    fireEvent.mouseLeave(btn1);
    fireEvent.mouseDown(btn1);
    fireEvent.mouseUp(btn1);
    fireEvent.click(btn1);
    t1.unmount();

    // ThemeToggle with startViewTransition mock
    const animateMock = vi.fn();
    document.documentElement.animate = animateMock;
    (document as unknown as { startViewTransition?: (cb: () => void) => { ready: Promise<void> } }).startViewTransition =
      (cb: () => void) => {
        cb();
        return { ready: Promise.resolve() };
      };
    const t2 = renderWithMantine(<ThemeToggle size={44} />);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(animateMock).toHaveBeenCalled());
    delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
    t2.unmount();

    // Navbar unauthenticated first (exercises desktop Log in / Create workspace hover + mobile drawer hover/close)
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    fetchSpy.mockResolvedValueOnce(new Response(null, { status: 401 }));
    const navGuest = renderWithMantine(<Navbar />);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith("/api/auth/me", expect.anything()));
    navGuest.container.querySelectorAll("a, button").forEach((el) => {
      fireEvent.mouseEnter(el);
      fireEvent.mouseLeave(el);
      fireEvent.mouseDown(el);
      fireEvent.mouseUp(el);
    });
    const openMenuBtn = navGuest.container.querySelector('button[aria-label="Open navigation menu"]');
    if (openMenuBtn) {
      fireEvent.click(openMenuBtn);
      await waitFor(() => expect(document.body.querySelector('button[aria-label="Close navigation menu"]')).toBeTruthy());
      document.body.querySelectorAll("a, button").forEach((el) => {
        fireEvent.mouseEnter(el);
        fireEvent.mouseLeave(el);
      });
      const closeBtn = document.body.querySelector('button[aria-label="Close navigation menu"]');
      if (closeBtn) fireEvent.click(closeBtn);
    }
    navGuest.unmount();

    // Navbar with pre-cached user -> authenticated -> logout
    setCachedAuthUser({ id: "u1", email: "alice@acme.com", fullName: "Alice" });
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ user: { id: "u1", email: "alice@acme.com", fullName: "Alice" } }), {
        status: 200,
      }),
    );
    const nav = renderWithMantine(<Navbar />);
    await waitFor(() => expect(nav.container.textContent).toContain("Open Workspace"));
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
    for (const button of nav.container.querySelectorAll("button")) {
      fireEvent.click(button);
    }
    nav.unmount();
  });

  it("exercises interactive states across all 9 landing sections", async () => {
    // Also exercise cached-image `img.complete === true` branches in HeroSection & VideoGuideSection
    Object.defineProperty(HTMLImageElement.prototype, "complete", {
      configurable: true,
      get: () => true,
    });
    const heroCached = renderWithMantine(<HeroSection />);
    heroCached.unmount();
    const videoCached = renderWithMantine(<VideoGuideSection />);
    videoCached.unmount();
    Object.defineProperty(HTMLImageElement.prototype, "complete", {
      configurable: true,
      get: () => false,
    });

    for (const Section of [
      HeroSection,
      BothSidesSection,
      CheckpointSection,
      CvssShowcaseSection,
      EvidenceBannerSection,
      ToolsetSection,
      CtaBannerSection,
      VideoGuideSection,
      WorkBehindSection,
    ]) {
      const rendered = renderWithMantine(<Section />);
      // Exercise img onLoad / onError
      rendered.container.querySelectorAll("img").forEach((img) => {
        fireEvent.load(img);
        fireEvent.error(img);
      });
      // Exercise interactive links, buttons, tabs, hover & double-click triggers
      rendered.container.querySelectorAll("a, button").forEach((el) => {
        fireEvent.mouseEnter(el);
        fireEvent.mouseLeave(el);
        fireEvent.click(el);
      });
      // Exercise WorkBehindSection data-*-trigger elements and outside-click dismissal
      const triggers = rendered.container.querySelectorAll(
        "[data-slice-trigger], [data-legend-trigger], [data-pill-trigger], [data-progress-trigger]",
      );
      triggers.forEach((el) => {
        fireEvent.mouseEnter(el);
        fireEvent.mouseLeave(el);
        fireEvent.click(el);
        fireEvent.click(el);
        fireEvent.doubleClick(el);
        fireEvent.touchEnd(el);
      });
      if (triggers.length > 0) {
        fireEvent.click(document.body);
      }

      // Exercise VideoGuideSection click + keyboard open + modal close button + Escape
      const playTrigger = rendered.container.querySelector('[aria-label="Play Caulvyn product walkthrough video"]');
      if (playTrigger) {
        fireEvent.click(playTrigger);
        await waitFor(() => expect(document.body.textContent).toContain("Close walkthrough"));
        const closeWalkthrough0 = Array.from(document.body.querySelectorAll("button")).find((b) =>
          b.textContent?.includes("Close walkthrough"),
        );
        if (closeWalkthrough0) fireEvent.click(closeWalkthrough0);
        fireEvent.keyDown(playTrigger, { key: "Enter" });
        await waitFor(() => expect(document.body.textContent).toContain("Close walkthrough"));
        const closeWalkthrough = Array.from(document.body.querySelectorAll("button")).find((b) =>
          b.textContent?.includes("Close walkthrough"),
        );
        if (closeWalkthrough) fireEvent.click(closeWalkthrough);
        fireEvent.keyDown(playTrigger, { key: " " });
        await waitFor(() => expect(document.body.textContent).toContain("Close walkthrough"));
        const modalCloseBtn = document.body.querySelector(".mantine-Modal-close");
        if (modalCloseBtn) fireEvent.click(modalCloseBtn);
      }

      rendered.unmount();
    }
  });
});
