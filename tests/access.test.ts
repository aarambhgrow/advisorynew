import { describe, expect, it } from "vitest";
import { publicService } from "../src/modules/catalog/public";
import { customerSafeOrder, jsonContainsCost, jsonContainsInternalNote } from "../src/lib/customer-safe";
import { customerCanAccessAsset } from "../src/lib/media-access";
import { canDelegate, isSuperAdmin } from "../src/lib/rbac";
import { signDownloadToken, verifyDownloadToken } from "../src/lib/download-token";
import type { Service } from "@prisma/client";

const service = {
  id: "svc1",
  categoryId: "cat1",
  name: "GST registration",
  slug: "gst-registration",
  shortDescription: "GST",
  fullDescription: "GST",
  whoNeeds: "",
  included: "",
  requiredDocuments: "",
  processSteps: "",
  preparationTime: "",
  governmentDisclaimer: "",
  faqsJson: [],
  terms: "",
  applicability: "",
  imageAssetId: null,
  costPaise: 40000,
  governmentFeeMode: "NOT_ENTERED",
  governmentFeePaise: null,
  governmentFeeMinPaise: null,
  governmentFeeMaxPaise: null,
  governmentFeeNote: null,
  salePricePaise: 149900,
  discountedPricePaise: null,
  gstRateBps: 1800,
  gstTreatment: "EXCLUSIVE",
  status: "PUBLISHED",
  workflowTemplateId: null,
  formId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
} as Service;

describe("customer responses", () => {
  it("never returns internal cost on public service payloads", () => {
    const payload = publicService(service);
    expect("costPaise" in payload).toBe(false);
    expect(jsonContainsCost(payload)).toBe(false);
  });

  it("strips cost snapshots from customer orders", () => {
    const safe = customerSafeOrder({
      id: "ord1",
      items: [{ title: "GST registration", costPaise: 40000, snapshotJson: { costPaise: 40000, chargedPricePaise: 149900 } }],
    });
    expect(jsonContainsCost(safe)).toBe(false);
    expect(safe.items[0].snapshotJson).toEqual({ chargedPricePaise: 149900 });
  });

  it("strips staff-only stage notes from customer orders", () => {
    const safe = customerSafeOrder({
      items: [{ snapshotJson: { title: "GST registration" } }],
      workflows: [{ stages: [{ internalNote: "staff only", customerMessage: "Please upload PAN" }] }],
    });
    expect(jsonContainsInternalNote(safe)).toBe(false);
    expect(safe.workflows?.[0].stages?.[0].customerMessage).toBe("Please upload PAN");
  });
});

describe("ownership and permissions", () => {
  it("denies another customer from a private file", () => {
    expect(customerCanAccessAsset("customer-b", {
      uploadedById: "customer-a",
      applicationOwners: ["customer-a"],
      versionOwners: [{ orderUserId: "customer-a", businessUserId: "customer-a" }],
    })).toBe(false);
    expect(customerCanAccessAsset("customer-a", {
      uploadedById: "staff",
      applicationOwners: ["customer-a"],
      versionOwners: [],
    })).toBe(true);
  });

  it("blocks permission grants the actor does not hold", () => {
    expect(canDelegate(new Set(["orders.view"]), ["settings.manage_settings"], false)).toBe(false);
    expect(isSuperAdmin({ roleNames: ["Sales Executive"] } as never)).toBe(false);
  });

  it("issues short-lived signed download tokens bound to one file and user", () => {
    process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-session-secret-key";
    const signed = signDownloadToken("asset-1", "user-a", 60);
    expect(verifyDownloadToken(signed.token)).toEqual({ assetId: "asset-1", userId: "user-a" });
    expect(verifyDownloadToken(signed.token.replace("asset-1", "asset-2"))).toBeNull();
  });
});
