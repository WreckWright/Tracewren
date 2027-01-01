import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithMantine } from "@/test-utils";
import { ConsentGate } from "@/components/workspace/ConsentGate";
import { AccountDataSettings } from "./AccountDataSettings";

describe("ConsentGate and AccountDataSettings", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("blocks workspace access when updated terms are required and unlocks after acceptance", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/auth/consent" && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify({ required: true, pending: { terms: "2027-01", privacy: null } }), { status: 200 });
      }
      if (url === "/api/auth/consent" && init?.method === "POST") {
        return new Response(JSON.stringify({ accepted: [{ document: "TERMS", version: "2027-01" }] }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 401 });
    });

    renderWithMantine(
      <ConsentGate userId="u-1" onSignOut={vi.fn()}>
        <div>Workspace Content</div>
      </ConsentGate>,
    );

    expect(await screen.findByText("We have updated our terms.")).toBeInTheDocument();
    expect(screen.queryByText("Workspace Content")).not.toBeInTheDocument();

    const acceptBtn = screen.getByRole("button", { name: "Accept and continue" });
    expect(acceptBtn).toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox"));
    expect(acceptBtn).toBeEnabled();
    fireEvent.click(acceptBtn);

    expect(await screen.findByText("Workspace Content")).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/auth/consent",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ acceptedTermsVersion: "2027-01" }) }),
    );
  });

  it("keeps Settings open for someone who has not accepted, so they can still leave", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ required: true, pending: { terms: "2", privacy: null } }), { status: 200 }));
    renderWithMantine(<ConsentGate exempt userId="u-1" onSignOut={vi.fn()}><div>Settings Content</div></ConsentGate>);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    expect(screen.getByText("Settings Content")).toBeInTheDocument();
    expect(screen.queryByText("We have updated our terms.")).not.toBeInTheDocument();
  });

  it("exports account data as JSON and submits account deletion with confirmation", async () => {
    const createUrl = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock");
    const revokeUrl = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ schema: "wreckwren-account-export-v1", account: { email: "a@b.test" } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ deleted: true, mode: "hard_deleted" }), { status: 200 }));

    renderWithMantine(<AccountDataSettings email="a@b.test" mfaEnabled={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Download JSON export" }));
    expect(await screen.findByText(/wreckwren-account-export\.json/)).toBeInTheDocument();
    expect(createUrl).toHaveBeenCalled();
    expect(revokeUrl).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    const confirmBtn = screen.getByRole("button", { name: "Confirm account deletion" });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "SecretPass123!" } });
    fireEvent.change(screen.getByLabelText("Type DELETE to confirm"), { target: { value: "DELETE" } });
    expect(confirmBtn).toBeEnabled();
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/auth/account/delete",
        expect.objectContaining({ method: "POST" }),
      );
    });
  });
});
