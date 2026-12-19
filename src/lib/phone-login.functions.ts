import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { completePhoneLogin, requestLoginOtp } from "./phone-login.server";
import { clientAddress } from "./request-address.server";

const phone = z.string().trim().max(32).regex(/^(?:\+91)?[6-9]\d{9}$/);
const name = z.string().trim().min(2).max(24);

// Public by design: these are the sign-in endpoints. Send limits and guess limits are enforced in the database.
export const requestLoginOtpFn = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ phone, registering: z.boolean() }).parse(input))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return requestLoginOtp(data.phone, data.registering, clientAddress());
  });

export const completePhoneLoginFn = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    phone, challengeId: z.string().uuid(), code: z.string().regex(/^\d{6}$/), name: name.optional(),
  }).parse(input))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return completePhoneLogin(data.phone, data.challengeId, data.code, data.name);
  });
