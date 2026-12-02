import { assertSameOrigin, handler, ok } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { destroySession } from "@/lib/session";
import { audit } from "@/lib/audit";

/** POST /api/auth/sign-out — signed-in users (any role). */
export const POST = handler(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser();
  await destroySession();
  await audit({ actorId: user.id, action: "auth.sign_out", entityType: "User", entityId: user.id }, req);
  return ok({ signedOut: true });
});
