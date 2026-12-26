import { expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/v1/customer/chat/route";
import { prisma } from "@/lib/db";
import { syncTeamReplies } from "@/lib/dashboard-chat";
import { readTeamReplies, sendTeamMessage } from "@/lib/whatsapp";

vi.mock("@/lib/db", () => ({
  prisma: {
    dashboardChat: { findMany: vi.fn(), upsert: vi.fn() },
    dashboardChatMessage: { findMany: vi.fn(), createMany: vi.fn() },
  },
}));
vi.mock("@/lib/whatsapp", () => ({ readTeamReplies: vi.fn(), sendTeamMessage: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/settings", () => ({
  flagEnabled: async () => true, SETTING_KEYS: {},
  getSetting: async (key: string) => key === "whatsapp.teamNumber" ? "919000000000" : "test",
}));
vi.mock("@/lib/http", () => ({
  requireCustomer: async () => ({ id: "clientA" }),
  assertCsrf: async () => {},
  jsonError: (error: string) => Response.json({ error }, { status: 400 }),
  jsonOk: (data: unknown) => Response.json(data),
}));

it("scopes dashboard history to the signed-in customer", async () => {
  vi.mocked(readTeamReplies).mockResolvedValue([]);
  vi.mocked(prisma.dashboardChatMessage.findMany).mockResolvedValue([]);
  await GET();
  expect(prisma.dashboardChatMessage.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { chat: { customerId: "clientA" } },
  }));
});

it("rejects a client-supplied recipient", async () => {
  const response = await POST(new Request("http://localhost", {
    method: "POST", body: JSON.stringify({ message: "hi", to: "919999999999" }),
  }));
  expect(response.status).toBe(400);
  expect(sendTeamMessage).not.toHaveBeenCalled();
});

it("stores replies only under matching chat codes and deduplicates provider IDs", async () => {
  vi.mocked(readTeamReplies).mockResolvedValue([
    { code: "0000000001", providerId: "one", body: "hello", createdAt: undefined },
    { code: "0000000002", providerId: "two", body: "unknown", createdAt: undefined },
  ]);
  vi.mocked(prisma.dashboardChat.findMany).mockResolvedValue([{ replyCode: "0000000001", id: "chat1", customerId: "clientA" }]);
  await syncTeamReplies({ token: "test", to: "919000000000", conversation: "team" });
  expect(prisma.dashboardChatMessage.createMany).toHaveBeenCalledWith({
    data: [{ chatId: "chat1", providerId: "one", fromTeam: true, body: "hello", createdAt: undefined }],
    skipDuplicates: true,
  });
});
