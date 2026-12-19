import { describe, expect, it } from "vitest";
import { toPublicSettings } from "../src/lib/settings";

describe("settings masking", () => {
  it("blanks encrypted secrets and marks them configured", () => {
    const map = toPublicSettings([
      { key: "razorpay.keyId", value: "rzp_test_public", encrypted: false },
      { key: "razorpay.keySecret", value: "super-secret-value", encrypted: true },
      { key: "resend.apiKey", value: "", encrypted: true },
    ]);
    expect(map["razorpay.keyId"]).toBe("rzp_test_public");
    expect(map["razorpay.keySecret"]).toBe("");
    expect(map["razorpay.keySecret.configured"]).toBe("true");
    expect(map["resend.apiKey"]).toBe("");
    expect(map["resend.apiKey.configured"]).toBeUndefined();
    expect(JSON.stringify(map)).not.toContain("super-secret-value");
  });
});
