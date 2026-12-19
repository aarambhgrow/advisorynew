import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const items = await prisma.orderItem.findMany({
    where: { order: { paymentStatus: "CAPTURED" } },
    include: { service: true, package: { include: { items: { include: { service: true } } } }, order: true },
  });

  for (const item of items) {
    const workflow = await prisma.orderWorkflow.findUnique({
      where: { orderItemId: item.id },
      include: { stages: { include: { stage: true }, orderBy: { stage: { sequence: "asc" } } } },
    });
    if (!workflow) continue;
    const formId = item.service?.formId || item.package?.items.find((row) => row.service.formId)?.service.formId || null;
    if (formId) {
      const existing = await prisma.formSubmission.findFirst({ where: { orderId: item.orderId, formId } });
      if (!existing) {
        await prisma.formSubmission.create({
          data: {
            formId,
            orderId: item.orderId,
            orderStageId: workflow.stages[0]?.id,
            userId: item.order.userId,
            status: "DRAFT",
          },
        });
      }
    }
    for (const orderStage of workflow.stages) {
      if (!orderStage.stage.formId) continue;
      const existing = await prisma.formSubmission.findFirst({
        where: { orderStageId: orderStage.id, formId: orderStage.stage.formId },
      });
      if (existing) continue;
      await prisma.formSubmission.create({
        data: {
          formId: orderStage.stage.formId,
          orderId: item.orderId,
          orderStageId: orderStage.id,
          userId: item.order.userId,
          status: "DRAFT",
        },
      });
    }
  }

  const forms = await prisma.dynamicForm.findMany({ select: { slug: true, name: true } });
  const submissions = await prisma.formSubmission.count();
  const gst = await prisma.service.findUnique({ where: { slug: "gst-registration" }, select: { formId: true, status: true, salePricePaise: true } });
  console.log(JSON.stringify({ forms, submissions, gst }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
