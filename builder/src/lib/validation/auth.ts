import { z } from "zod";
import { phoneSchema } from "../phone";

export const otpRequestSchema = z.object({ phone: phoneSchema });

export const otpVerifySchema = z.object({
  challengeId: z.uuid({ message: "Sign-in request not found. Ask for a new code." }),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code we sent you."),
});
