type CostBearingItem = {
  costPaise?: number;
  snapshotJson?: unknown;
};

type StaffStage = {
  internalNote?: string | null;
  [key: string]: unknown;
};

export function stripCostSnapshot(snapshot: unknown) {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return snapshot;
  const copy = { ...(snapshot as Record<string, unknown>) };
  delete copy.costPaise;
  delete copy.totalCostPaise;
  return copy;
}

export function customerSafeItems<T extends CostBearingItem>(items: T[]) {
  return items.map((item) => {
    const rest = { ...item };
    delete rest.costPaise;
    return {
      ...rest,
      snapshotJson: item.snapshotJson === undefined ? undefined : stripCostSnapshot(item.snapshotJson),
    };
  });
}

function stripStaffStage<T extends StaffStage>(stage: T) {
  const rest = { ...stage };
  delete rest.internalNote;
  return rest;
}

function stripUserSecrets(user: unknown) {
  if (!user || typeof user !== "object" || Array.isArray(user)) return user;
  const rest = { ...(user as Record<string, unknown>) };
  delete rest.passwordHash;
  delete rest.mfaSecretEnc;
  delete rest.failedLoginCount;
  delete rest.lockedUntil;
  return rest;
}

export function customerSafeOrder<T extends { items: CostBearingItem[]; user?: unknown; workflows?: { stages?: StaffStage[] }[]; documents?: { internalRemarks?: string | null }[]; applications?: object[] }>(order: T) {
  return {
    ...order,
    ...(order.user !== undefined ? { user: stripUserSecrets(order.user) } : {}),
    items: customerSafeItems(order.items),
    documents: order.documents?.map((document) => {
      const rest = { ...document };
      delete rest.internalRemarks;
      return rest;
    }),
    applications: order.applications?.map((application) => {
      const rest = { ...(application as Record<string, unknown>) };
      delete rest.internalNote;
      return rest;
    }),
    workflows: order.workflows?.map((workflow) => ({
      ...workflow,
      stages: workflow.stages?.map((stage) => stripStaffStage(stage)),
    })),
  };
}

export function jsonContainsCost(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  if (Array.isArray(payload)) return payload.some((item) => jsonContainsCost(item));
  const record = payload as Record<string, unknown>;
  if ("costPaise" in record || "totalCostPaise" in record || "internalNote" in record) return true;
  return Object.values(record).some((value) => jsonContainsCost(value));
}

export function jsonContainsInternalNote(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  if (Array.isArray(payload)) return payload.some((item) => jsonContainsInternalNote(item));
  const record = payload as Record<string, unknown>;
  if ("internalNote" in record) return true;
  return Object.values(record).some((value) => jsonContainsInternalNote(value));
}
