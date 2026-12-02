import "server-only";
import { ApiError } from "./api";
import { getSessionUser, type SessionUser } from "./session";
import type { Role } from "@/generated/prisma/enums";

/**
 * Role-based access for API routes.
 *   OWNER — a business owner; may only touch their own projects.
 *   ADMIN — Xdosdev staff; may read and manage every project, integrations and the audit log.
 */
export async function requireUser(roles?: Role[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new ApiError("UNAUTHENTICATED", "Please sign in.");
  if (roles && !roles.includes(user.role)) {
    throw new ApiError("FORBIDDEN", "You don't have access to this.");
  }
  return user;
}

export const requireAdmin = () => requireUser(["ADMIN"]);

/** Tenant filter: owners see only their own rows; admins see all. */
export function ownerScope(user: SessionUser): { ownerId?: string } {
  return user.role === "ADMIN" ? {} : { ownerId: user.id };
}
