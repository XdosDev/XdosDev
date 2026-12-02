import { handler, ok } from "@/lib/api";
import { requireUser } from "@/lib/authz";

/** GET /api/auth/me — signed-in users (any role). Returns only safe fields. */
export const GET = handler(async () => {
  const user = await requireUser();
  return ok({ user });
});
