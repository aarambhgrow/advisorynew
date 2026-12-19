import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { getSetting, getSettingsMap } from "@/lib/settings";
import { confirmPayment, handleRazorpayWebhook } from "@/modules/checkout/service";

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(), claim: vi.fn(), order: vi.fn(), lookup: vi.fn(),
}));
vi.mock("razorpay", () => ({default: class {payments = {fetch:mocks.fetch}}}));
vi.mock("@/lib/db", () => ({prisma:{
  setting:{findMany:async()=>[],findUnique:mocks.lookup},
  order:{findUnique:mocks.order,findUniqueOrThrow:mocks.order},
  payment:{findFirst:async()=>null,updateMany:mocks.claim},
}}));
vi.mock("@/modules/notifications/service",()=>({enqueueNotification:vi.fn()}));
vi.mock("@/modules/workflows/engine",()=>({attachWorkflowForOrderItem:vi.fn()}));
const input = {orderId:"internal", razorpayOrderId:"order_1", razorpayPaymentId:"pay_1",
  razorpaySignature:createHmac("sha256","dummy-secret").update("order_1|pay_1").digest("hex")};
const remote = {id:"pay_1",order_id:"order_1",currency:"INR",amount:12300,status:"captured"};
beforeEach(()=>{
  vi.stubEnv("RAZORPAY_KEY_ID","rzp_test_example");
  vi.stubEnv("RAZORPAY_KEY_SECRET","dummy-secret");
  vi.stubEnv("RAZORPAY_WEBHOOK_SECRET","dummy-webhook");
  mocks.order.mockResolvedValue({id:"internal",payments:[{id:"payment",purpose:"CHECKOUT",providerOrderId:"order_1",amountPaise:12300}]});
});
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks()});

it("uses environment keys without returning secrets to admin clients",async()=>{
  expect(await getSetting("razorpay.keySecret")).toBe("dummy-secret");
  const settings=await getSettingsMap();
  expect(settings["razorpay.keySecret.configured"]).toBe("true");
  expect(JSON.stringify(settings)).not.toContain("dummy-");
  vi.stubEnv("RAZORPAY_KEY_SECRET","");
  expect(await getSetting("razorpay.keySecret")).toBe("");
  expect(mocks.lookup).not.toHaveBeenCalled();
});
it("rejects unsigned webhook data before processing",async()=>{
  await expect(handleRazorpayWebhook("invalid","bad")).rejects.toMatchObject({status:400});
});
it("rejects wrong order and signature before gateway lookup",async()=>{
  await expect(confirmPayment({...input,razorpayOrderId:"other"})).rejects.toMatchObject({status:404});
  await expect(confirmPayment({...input,razorpaySignature:"bad"})).rejects.toMatchObject({status:400});
  expect(mocks.fetch).not.toHaveBeenCalled();
});
it.each([{amount:1},{currency:"USD"},{order_id:"other"},{status:"authorized"},{id:"other"}])("rejects mismatched capture %j",async(change)=>{
  mocks.fetch.mockResolvedValue({...remote,...change});
  await expect(confirmPayment(input)).rejects.toMatchObject({status:409});
  expect(mocks.claim).not.toHaveBeenCalled();
});
it("checks capture before claiming and skips duplicate fulfilment",async()=>{
  mocks.fetch.mockResolvedValue(remote);
  mocks.claim.mockResolvedValue({count:0});
  await confirmPayment(input);
  expect(mocks.claim).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({providerPaymentId:"pay_1",status:"CAPTURED"})}));
});
