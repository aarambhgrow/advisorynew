export function notificationVars(input: {
  customerName?: string | null;
  orderNumber?: string | null;
  serviceName?: string | null;
  currentStage?: string | null;
  acknowledgementNumber?: string | null;
  assignedTeam?: string | null;
  portalPath?: string;
}) {
  return {
    customer_name: input.customerName || "",
    order_id: input.orderNumber || "",
    service_name: input.serviceName || "",
    current_stage: input.currentStage || "",
    acknowledgement_number: input.acknowledgementNumber || "",
    assigned_team: input.assignedTeam || "",
    portal_link: input.portalPath ? `${process.env.APP_URL || ""}${input.portalPath}` : "",
  };
}
