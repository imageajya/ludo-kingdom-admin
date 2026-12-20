import { describe, expect, it } from "vitest";
import { paymentDestinations } from "@/lib/payment-destinations";
describe("trusted provider destinations", () => {
  it("uses the published site for both the return and callback", () => {
    expect(paymentDestinations()).toEqual({
      redirectUrl: "https://ludo-lounge-control.lovable.app/deposit",
      callbackUrl: "https://ludo-lounge-control.lovable.app/api/mxpay/callback",
    });
  });
});