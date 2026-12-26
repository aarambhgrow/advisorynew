import { afterEach, expect, it, vi } from "vitest";
import { checkWhatsAppAccount, findTeamConversation, sendTeamMessage, readTeamReplies } from "@/lib/whatsapp";

afterEach(() => vi.unstubAllGlobals());

it("checks the saved bearer token and returns only account details and permissions", async () => {
  const account = { id: "a", name: "Support" };
  const scopes = ["messages:send", "messages:read"];
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: { account, key: { id: "private", scopes } } }));
  vi.stubGlobal("fetch", fetchMock);
  await expect(checkWhatsAppAccount(" test ")).resolves.toEqual({ account, key: { scopes } });
  expect(fetchMock).toHaveBeenCalledWith("https://wa.aarambhgrow.tech/api/v1/me", expect.objectContaining({
    headers: { Authorization: "Bearer test" }, redirect: "error", cache: "no-store",
  }));
});

it("rejects invalid credentials without exposing the upstream body", async () => {
  vi.stubGlobal("fetch", async () => new Response("secret", { status: 401 }));
  await expect(checkWhatsAppAccount("test")).rejects.toThrow(/^WhatsApp rejected the API token$/);
});

it("rejects unexpected account data", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ data: {} }));
  await expect(checkWhatsAppAccount("test")).rejects.toThrow("Invalid WhatsApp account response");
});

it("sends only to the configured team and includes reply instructions", async () => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: {} }));
  vi.stubGlobal("fetch", fetchMock);
  await sendTeamMessage("test", "919000000000", "012345ABCD", "Hello");
  expect(fetchMock.mock.calls[0][0]).toBe("https://wa.aarambhgrow.tech/api/v1/messages");
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
    to: "919000000000", content_text: expect.stringContaining("#012345ABCD"),
  });
});

it("ignores outbound echoes, unrelated team text and malformed reply codes", async () => {
  const row = { id: "m1", direction: "inbound", content_text: "#abcd123456 Hello" };
  vi.stubGlobal("fetch", async () => Response.json({ data: [
    row, { ...row, direction: "outbound" }, { ...row, content_text: "private" },
    { ...row, content_text: "#ABCD1234567 invalid" },
  ] }));
  await expect(readTeamReplies("test", "team")).resolves.toEqual([
    { code: "ABCD123456", providerId: "m1", body: "Hello" },
  ]);
});

it("matches the full team number across conversation pages", async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ data: [{ id: "wrong", contact: { phone: "19000000000" } }], meta: { next_cursor: "next" } }))
    .mockResolvedValueOnce(Response.json({ data: [{ id: "team", contact: { phone: "+91 9000000000" } }], meta: { next_cursor: null } }));
  vi.stubGlobal("fetch", fetchMock);
  await expect(findTeamConversation("test", "919000000000")).resolves.toBe("team");
  expect(fetchMock.mock.calls[1][0]).toContain("cursor=next");
});
