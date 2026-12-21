import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { fireEvent, waitFor } from "@testing-library/react";
import { renderWithMantine } from "@/test-utils";
import { mockPush, setMockSearchParams } from "../../../vitest.setup";
import OnboardingPage from "@/app/onboarding/page";
import * as totpVerifyModule from "@/lib/totp-verify";

import QRCode from "qrcode";

vi.mock("qrcode", () => ({
  default: {
    toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,MOCKQR"),
  },
}));

vi.mock("@/lib/openpgp-v6", () => ({
  generateOpenPgpV6Keypair: vi.fn().mockImplementation(async ({ name, passphrase }: any) => ({
    publicKeyArmored: `-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nMOCK_${name}\n-----END PGP PUBLIC KEY BLOCK-----`,
    privateKeyArmored: `-----BEGIN PGP PRIVATE KEY BLOCK-----\n\nMOCK_${passphrase}\n-----END PGP PRIVATE KEY BLOCK-----`,
    fingerprint: "a".repeat(64),
    createdAt: "2026-12-20T00:00:00.000Z",
  })),
  runRecoveryKeyDecryptionChallenge: vi.fn().mockImplementation(async ({ privateKeyArmored, passphrase }: any) =>
    privateKeyArmored.includes(`MOCK_${passphrase}`),
  ),
}));

describe("OnboardingPage full 7-step DOM & error coverage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    setMockSearchParams("");
    mockPush.mockReset();
  });

  it("handles unauthenticated 401, network failure, and fallback org without slug/domain", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    // 1. 401 -> redirects to /auth/login (lines 216-217)
    fetchSpy.mockResolvedValueOnce(new Response(null, { status: 401 }));
    const unauth = renderWithMantine(<OnboardingPage />);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    unauth.unmount();

    // 2. Network error -> redirects to /auth/login (line 281)
    fetchSpy.mockRejectedValueOnce(new Error("Network down"));
    const errView = renderWithMantine(<OnboardingPage />);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    errView.unmount();

    // 3. Authenticated with no ?slug= and no domain on org -> covers lines 229, 241-242, 271 & mfaEnabled=true skip branch (lines 367-371)
    fetchSpy.mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/auth/me")) {
        return new Response(
          JSON.stringify({
            user: { id: "u1", email: "owner@acme.com", fullName: "Alice Owner", mfaEnabled: true },
            memberships: [
              {
                organizationId: "org-fallback",
                organizationName: "Fallback Org",
                organizationSlug: "fallback-org",
                role: "ORG_OWNER",
                domain: null,
                domainVerified: false,
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    setMockSearchParams("step=2");
    const mfaSkipView = renderWithMantine(<OnboardingPage />);
    await waitFor(() => expect(mfaSkipView.container.textContent).toContain("Confirm current 6-digit code"));
    // Click Verify with empty code when mfaVerified is already true -> covers lines 367-371
    const verifyBtn = Array.from(mfaSkipView.container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Verify|Continue/i),
    );
    if (verifyBtn) fireEvent.click(verifyBtn);
    await waitFor(() => expect(mfaSkipView.container.textContent).toMatch(/DNS|domain/i));
    mfaSkipView.unmount();

    // Also mount with domainVerified: true & mfaEnabled: false on ?step=2 + QR error -> covers lines 245-246, 291-298, 322
    vi.mocked(QRCode.toDataURL).mockRejectedValueOnce(new Error("QR canvas unavailable"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchSpy.mockImplementationOnce(async () =>
      new Response(
        JSON.stringify({
          user: { id: "u1", email: "owner@acme.com", fullName: "Alice Owner", mfaEnabled: false },
          memberships: [
            {
              organizationId: "org-prever",
              organizationName: "PreVerified Org",
              organizationSlug: "prever-org",
              role: "ORG_OWNER",
              domain: "prever.com",
              domainVerified: true,
            },
          ],
        }),
        { status: 200 },
      ),
    );
    setMockSearchParams("slug=prever-org&step=2");
    const preVerView = renderWithMantine(<OnboardingPage />);
    await waitFor(() => expect(preVerView.container.textContent).toContain("Confirm current 6-digit code"));
    preVerView.unmount();

    // Also mount with no ?step= and no ?slug= to hit line 271 (setActiveStep(1))
    setMockSearchParams("");
    const noSlugView = renderWithMantine(<OnboardingPage />);
    await waitFor(() => expect(noSlugView.container.textContent).toContain("Fallback Org"));
    noSlugView.unmount();
  });

  it("walks continuously from Step 1 through Step 7 covering all validations, copies, errors, and activation", async () => {
    const verifySpy = vi.spyOn(totpVerifyModule, "verifyTotpClient");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    let verifyDomainAttempts = 0;
    let activateAttempts = 0;

    fetchSpy.mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/auth/me")) {
        return new Response(
          JSON.stringify({
            user: { id: "u1", email: "owner@acme.com", fullName: "Alice Owner", mfaEnabled: false },
            memberships: [
              {
                organizationId: "11111111-1111-4111-8111-111111111111",
                organizationName: "Acme Cyber",
                organizationSlug: "acme-cyber",
                role: "ORG_OWNER",
                domain: "acme.com",
                domainVerified: false,
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/api/auth/verify-domain")) {
        verifyDomainAttempts += 1;
        if (verifyDomainAttempts === 1) {
          return new Response(JSON.stringify({ message: "TXT record not found yet" }), { status: 400 });
        }
        return new Response(JSON.stringify({ verified: true, domain: "acme.com" }), { status: 200 });
      }
      if (url.includes("/api/auth/complete-onboarding")) {
        activateAttempts += 1;
        if (activateAttempts === 1) {
          return new Response(JSON.stringify({ message: "Activation transient error" }), { status: 500 });
        }
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    setMockSearchParams("slug=acme-cyber&step=1");
    const { container, unmount } = renderWithMantine(<OnboardingPage />);
    await waitFor(() => expect(container.querySelector('input[placeholder="e.g. Northstar Security"]')).toBeTruthy());

    // STEP 1: Edit all 4 fields, test empty validation (line 352), then proceed to Step 2
    const orgNameInp = container.querySelector<HTMLInputElement>('input[placeholder="e.g. Northstar Security"]')!;
    const slugInp = container.querySelector<HTMLInputElement>('input[placeholder="e.g. northstar"]')!;
    const progInp = container.querySelector<HTMLInputElement>('input[placeholder="e.g. Core vulnerability disclosure"]')!;
    const urlInp = container.querySelector<HTMLInputElement>('input[placeholder="e.g. https://domain.example/security"]')!;

    fireEvent.change(orgNameInp, { target: { value: "" } });
    const step1Btn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Save|Continue|Next/i),
    )!;
    fireEvent.click(step1Btn);
    expect(container.textContent).toContain("Organization name and slug are required");

    fireEvent.change(orgNameInp, { target: { value: "Acme Cyber" } });
    fireEvent.change(slugInp, { target: { value: "acme-cyber-v2" } });
    fireEvent.change(slugInp, { target: { value: "acme-cyber" } });
    fireEvent.change(progInp, { target: { value: "Core VDP" } });
    fireEvent.change(urlInp, { target: { value: "https://acme.com/vdp" } });
    fireEvent.click(step1Btn);

    // STEP 2: Test Back button to Step 1 (line 1263), then re-advance to Step 2
    await waitFor(() => expect(container.querySelector('input[placeholder="123 456"]')).toBeTruthy());
    const backFrom2 = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Back");
    if (backFrom2) {
      fireEvent.click(backFrom2);
      await waitFor(() => expect(container.querySelector('input[placeholder="e.g. Northstar Security"]')).toBeTruthy());
      const step1BtnAgain = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.match(/Save|Continue|Next/i),
      )!;
      fireEvent.click(step1BtnAgain);
      await waitFor(() => expect(container.querySelector('input[placeholder="123 456"]')).toBeTruthy());
    }
    const revealBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/manual|secret|key/i),
    );
    if (revealBtn) fireEvent.click(revealBtn);
    const copySecretBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Copy/i),
    );
    if (copySecretBtn) fireEvent.click(copySecretBtn);

    const mfaInput = container.querySelector<HTMLInputElement>('input[placeholder="123 456"]')!;
    const mfaSubmitBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Verify|Confirm/i),
    )!;
    fireEvent.change(mfaInput, { target: { value: "12" } });
    fireEvent.click(mfaSubmitBtn);
    expect(container.textContent).toContain("6-digit numerical");

    fireEvent.change(mfaInput, { target: { value: "000000" } });
    verifySpy.mockResolvedValueOnce(false);
    fireEvent.click(mfaSubmitBtn);
    await waitFor(() => expect(container.textContent).toContain("Invalid authenticator code"));

    fireEvent.change(mfaInput, { target: { value: "123456" } });
    verifySpy.mockResolvedValueOnce(true);
    fireEvent.click(mfaSubmitBtn);

    // STEP 3: Edit domain input to a distinct value (line 1366), test Back to Step 2 (line 1426), return, copy TXT host & value, verify error (400), verify success (200) -> Step 4
    await waitFor(() => expect(container.querySelector('input[placeholder="e.g. northstar.example"]')).toBeTruthy());
    const domainInp = container.querySelector<HTMLInputElement>('input[placeholder="e.g. northstar.example"]')!;
    fireEvent.change(domainInp, { target: { value: "security.acme.com" } });
    fireEvent.change(domainInp, { target: { value: "acme.com" } });
    const backFrom3 = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Back");
    if (backFrom3) {
      fireEvent.click(backFrom3);
      await waitFor(() => expect(container.querySelector('input[placeholder="123 456"]')).toBeTruthy());
      // Click unlocked Step 3 item in segmented timeline <ol.mini li> (lines 950-951)
      const timelineItems = container.querySelectorAll("ol.mini li");
      if (timelineItems[2]) fireEvent.click(timelineItems[2]);
      await waitFor(() => expect(container.querySelector('input[placeholder="e.g. northstar.example"]')).toBeTruthy());
    }
    Array.from(container.querySelectorAll("button"))
      .filter((b) => b.textContent?.match(/Copy/i))
      .forEach((b) => fireEvent.click(b));

    const verifyDomainBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Verify DNS|Verify Domain|Check DNS/i),
    )!;
    fireEvent.click(verifyDomainBtn);
    await waitFor(() => expect(container.textContent).toContain("TXT record not found yet"));

    fireEvent.click(verifyDomainBtn);
    await waitFor(() =>
      expect(container.querySelector('input[placeholder="Passphrase to protect local key (min 8 chars)"]')).toBeTruthy(),
    );

    // Click Back from Step 4 to Step 3 (line 1563) and click Continue to Step 4 (lines 1435-1436)
    const backFrom4 = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Back");
    if (backFrom4) {
      fireEvent.click(backFrom4);
      await waitFor(() => expect(container.textContent).toMatch(/Continue|Domain.*Verified/i));
      const cont4 = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.match(/Continue/i),
      );
      if (cont4) fireEvent.click(cont4);
    }

    // STEP 4: Personal key passphrase validation (short, mismatch) + generate & download -> Step 5
    await waitFor(() =>
      expect(container.querySelector('input[placeholder="Passphrase to protect local key (min 8 chars)"]')).toBeTruthy(),
    );
    const p1 = container.querySelector<HTMLInputElement>('input[placeholder="Passphrase to protect local key (min 8 chars)"]')!;
    const p2 = container.querySelector<HTMLInputElement>('input[placeholder="Repeat passphrase"]')!;
    const genBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Generate|Download/i),
    )!;

    fireEvent.change(p1, { target: { value: "short" } });
    fireEvent.change(p2, { target: { value: "short" } });
    fireEvent.click(genBtn);
    expect(container.textContent).toContain("at least 8 characters");

    fireEvent.change(p1, { target: { value: "StrongPass123!" } });
    fireEvent.change(p2, { target: { value: "Different123!" } });
    fireEvent.click(genBtn);
    expect(container.textContent).toContain("do not match");

    fireEvent.change(p2, { target: { value: "StrongPass123!" } });
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ id: "k-1", fingerprint: "a".repeat(64) }), { status: 201 }));
    fireEvent.click(genBtn);

    // Now on Step 5! Verify Step 4 posted to POST /api/v1/keys (not /api/v1/keys/me)
    await waitFor(() =>
      expect(container.querySelector('input[placeholder="Enter offline master passphrase (min 8 chars)"]')).toBeTruthy(),
    );
    expect(fetchSpy).toHaveBeenCalledWith("/api/v1/keys", expect.objectContaining({ method: "POST" }));
    expect(fetchSpy.mock.calls.some((c) => String(c[0]).includes("/api/v1/keys/me"))).toBe(false);
    const backTo4 = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.match(/Back/i));
    if (backTo4) {
      fireEvent.click(backTo4);
      await waitFor(() => expect(container.textContent).toMatch(/Continue|Key generated/i));
      const cont5 = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.match(/Continue/i));
      if (cont5) fireEvent.click(cont5);
    }

    // STEP 5: Recovery key validations (short, mismatch, unchecked ack), challenge before download, download, empty test pass, wrong test pass, right test pass -> Step 6
    await waitFor(() =>
      expect(container.querySelector('input[placeholder="Enter offline master passphrase (min 8 chars)"]')).toBeTruthy(),
    );
    const r1 = container.querySelector<HTMLInputElement>('input[placeholder="Enter offline master passphrase (min 8 chars)"]')!;
    const r2 = container.querySelector<HTMLInputElement>('input[placeholder="Repeat master passphrase"]')!;
    const dlBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Download Master Recovery Key"),
    )!;
    const testBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Decrypt & Verify Key Offline"),
    )!;

    fireEvent.change(r1, { target: { value: "short" } });
    fireEvent.change(r2, { target: { value: "short" } });
    fireEvent.click(dlBtn);
    expect(container.textContent).toContain("at least 8 characters");

    fireEvent.change(r1, { target: { value: "MasterRecovery123!" } });
    fireEvent.change(r2, { target: { value: "Mismatch123!" } });
    fireEvent.click(dlBtn);
    expect(container.textContent).toContain("do not match");

    // Same passphrase as Step 4 personalPassphrase -> security risk rejection (lines 474-477)
    fireEvent.change(r1, { target: { value: "StrongPass123!" } });
    fireEvent.change(r2, { target: { value: "StrongPass123!" } });
    fireEvent.click(dlBtn);
    expect(container.textContent).toContain("must be different from your personal encryption passphrase");

    fireEvent.change(r1, { target: { value: "MasterRecovery123!" } });
    fireEvent.change(r2, { target: { value: "MasterRecovery123!" } });
    fireEvent.click(dlBtn);
    await waitFor(() => expect(container.textContent).toContain("Re-download"));

    // Now recoveryDownloaded === true -> run test challenge: empty, wrong, matching
    const testInp = container.querySelector<HTMLInputElement>('input[placeholder="Type the recovery passphrase you just set"]')!;
    fireEvent.click(testBtn);
    await waitFor(() => expect(container.textContent).toContain("Enter the offline key passphrase"));

    fireEvent.change(testInp, { target: { value: "WrongPass" } });
    fireEvent.click(testBtn);
    await waitFor(() => expect(container.textContent).toContain("Decryption challenge failed"));

    fireEvent.change(testInp, { target: { value: "MasterRecovery123!" } });
    fireEvent.click(testBtn);

    // Now on Step 6! Go back to Step 5 and click Continue to Step 6 (lines 1741-1742)
    await waitFor(() => expect(container.textContent).toMatch(/Defenders|Triage|Confirm/i));
    const backTo5 = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.match(/Back/i));
    if (backTo5) {
      fireEvent.click(backTo5);
      await waitFor(() => expect(container.textContent).toMatch(/Continue/i));
      const cont6 = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.match(/Continue/i));
      if (cont6) fireEvent.click(cont6);
    }

    // STEP 6: Confirm defenders -> Step 7 (lines 525-527)
    const confirmDefBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Confirm|Continue|Proceed/i),
    )!;
    fireEvent.click(confirmDefBtn);

    // STEP 7: Test Back to Step 6 (line 1989) then return to Step 7, then Activate error (500) & success (200)
    await waitFor(() => expect(container.textContent).toMatch(/Activate|Sign/i));
    const backFrom7 = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Back");
    if (backFrom7) {
      fireEvent.click(backFrom7);
      await waitFor(() => expect(container.textContent).toMatch(/Confirm|Defenders/i));
      const confirmDefAgain = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.match(/Confirm|Continue|Proceed/i),
      )!;
      fireEvent.click(confirmDefAgain);
      await waitFor(() => expect(container.textContent).toMatch(/Activate|Sign/i));
    }
    const activateBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Sign|Activate/i),
    )!;
    fireEvent.click(activateBtn);
    await waitFor(() => expect(container.textContent).toContain("Activation transient error"));

    fireEvent.click(activateBtn);
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/workspace"), { timeout: 3000 });
    unmount();
  }, 60_000);
});
