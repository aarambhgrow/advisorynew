import { Worker } from "bullmq";
import { getRedis } from "../lib/rate-limit";
import { deliverNotification, notificationQueueName } from "../modules/notifications/service";
import { retryPendingR2 } from "../modules/storage/service";
import { escalateOverdueStages } from "../modules/workflows/engine";

const worker = new Worker(
  notificationQueueName,
  async (job) => {
    await deliverNotification(job.data.notificationId);
  },
  { connection: getRedis() },
);

worker.on("failed", (job, error) => {
  console.error("Notification job failed", job?.id, error);
});

async function maintenance() {
  try {
    const storage = await retryPendingR2();
    const overdue = await escalateOverdueStages();
    if (storage.retried || overdue) {
      console.log("Maintenance", { storage, overdue });
    }
  } catch (error) {
    console.error("Maintenance failed", error);
  }
}

void maintenance();
setInterval(() => { void maintenance(); }, 5 * 60 * 1000);

console.log("AarambhGrow worker started");
