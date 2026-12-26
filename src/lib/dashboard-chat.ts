import { flagEnabled, getSetting, SETTING_KEYS } from "@/lib/settings";
import { prisma } from "@/lib/db";
import { readTeamReplies } from "@/lib/whatsapp";
import { rateLimit } from "@/lib/rate-limit";

async function linkedChat() {
  const [token, to, conversation] = await Promise.all([
    getSetting(SETTING_KEYS.whatsappToken, process.env.WHATSAPP_API_TOKEN),
    getSetting("whatsapp.teamNumber"),
    getSetting("whatsapp.conversationId"),
  ]);
  if (!token.trim() || !/^[1-9]\d{7,14}$/.test(to) || !/^[a-zA-Z0-9_-]{1,128}$/.test(conversation)) return null;
  return { token, to, conversation };
}

export async function chatConfig() {
  return await flagEnabled(SETTING_KEYS.whatsappEnabled) ? linkedChat() : null;
}

export async function dashboardChatStatus() {
  if (!(await flagEnabled(SETTING_KEYS.whatsappEnabled))) return "disabled";
  return await linkedChat() ? "ready" : "unavailable";
}

export async function syncTeamReplies(config: NonNullable<Awaited<ReturnType<typeof chatConfig>>>) {
  // One fetch per team conversation, shared across all open dashboard chats.
  if (!(await rateLimit("wa-sync:" + config.conversation, 1, 8)).allowed) return;
  const replies = await readTeamReplies(config.token, config.conversation);
  if (!replies.length) return;
  const chats = await prisma.dashboardChat.findMany({
    where: { replyCode: { in: replies.map(reply => reply.code) } },
    select: { id: true, replyCode: true },
  });
  const ids = new Map(chats.map(chat => [chat.replyCode, chat.id]));
  const data = replies.flatMap(({ code, ...message }) => {
    const chatId = ids.get(code);
    return chatId ? [{ ...message, chatId, fromTeam: true }] : [];
  });
  if (data.length) await prisma.dashboardChatMessage.createMany({ data, skipDuplicates: true });
}
