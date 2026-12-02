import "server-only";
import { env } from "./env";
import { maskPhone } from "./phone";

/**
 * Sends a sign-in code by SMS.
 * Only the "console" provider exists today: development-only, prints the code to the
 * server log, and env() refuses it in production. A real SMS provider (Termii) is
 * added on Day 5 once its account is approved.
 */
export async function sendSignInCode(phone: string, code: string): Promise<void> {
  const provider = env().SMS_PROVIDER;
  switch (provider) {
    case "console":
      console.info(`[sms:console] sign-in code for ${maskPhone(phone)}: ${code}`);
      return;
  }
}
