import { chatConfig, syncTeamReplies } from "../lib/dashboard-chat";
import { prisma } from "../lib/db";
import { processNotifications } from "../modules/notifications/service";
import { retryPendingR2 } from "../modules/storage/service";
import { escalateOverdueStages } from "../modules/workflows/engine";

async function main() {
  if (process.argv.includes("--maintenance")) {
    const results = await Promise.allSettled([
      prisma.$executeRaw`DELETE FROM RateLimit WHERE expiresAt <= UTC_TIMESTAMP(3) LIMIT 10000`,
      retryPendingR2(),
      escalateOverdueStages(),
    ]);
    for (const result of results) {
      if (result.status === "rejected") {
        console.error("Maintenance failed", result.reason);
        process.exitCode = 1;
      }
    }
  } else {
    const processed = await processNotifications();
    if (processed) console.log("Notifications processed", processed);
    const config = await chatConfig();
    if (config) await syncTeamReplies(config).catch(() => {
      console.error("Unable to sync WhatsApp dashboard replies");
      process.exitCode = 1;
    });
  }
}

main().catch((error) => {
  console.error("Scheduled task failed", error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
