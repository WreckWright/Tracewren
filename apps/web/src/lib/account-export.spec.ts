import { afterEach, describe, expect, it, vi } from "vitest";
import { collectAccountExport, openSealedTexts } from "./account-export";

vi.mock("./openpgp-v6", () => ({
  isArmoredPgpMessage: (v?: string | null) => Boolean(v?.startsWith("SEALED:")),
  decryptArmoredOpenPgpText: vi.fn(async ({ armoredMessage }: { armoredMessage: string }) => {
    if (armoredMessage.includes("other")) throw new Error("not for this key");
    return armoredMessage.slice(7);
  }),
}));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
afterEach(() => vi.restoreAllMocks());

describe("account export", () => {
  const serve = (broken = "") =>
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input).replace("/api/auth/account/export", "");
      if (broken && url.includes(broken)) return json({ message: "down" }, 503);
      if (url === "") return json({ schema: "x", memberships: [{ organizationId: "o-1", status: "ACTIVE" }, { organizationId: "o-2", status: "INACTIVE" }] });
      if (url === "/reports?") return json({ items: [{ id: "r1" }], next: "r1" });
      if (url === "/reports?after=r1") return json({ items: [{ id: "r2" }], next: null });
      if (url === "/messages?organizationId=o-1") return json({ items: [{ id: "m1" }], next: "m1" });
      if (url === "/messages?organizationId=o-1&after=m1") return json({ items: [{ id: "m2" }], next: null });
      return json({ message: `unexpected ${url}` }, 404);
    });

  it("follows every page, and asks only for workspaces the person is still in", async () => {
    serve();
    await expect(collectAccountExport()).resolves.toMatchObject({ reports: [{ id: "r1" }, { id: "r2" }], messagesYouWrote: [{ id: "m1" }, { id: "m2" }] });
  });

  it("fails as a whole when one page fails, so a partial file never looks complete", async () => {
    serve("after=m1");
    await expect(collectAccountExport()).rejects.toThrow();
  });

  it("opens what the key can read at any depth, and counts what stays sealed", async () => {
    const data = { a: "plain", n: 3, none: null, list: [{ body: "SEALED:hello" }, { body: "SEALED:other" }] };
    await expect(openSealedTexts(data, "KEY")).resolves.toEqual({ data: { a: "plain", n: 3, none: null, list: [{ body: "hello" }, { body: "SEALED:other" }] }, stillSealed: 1 });
  });
});
