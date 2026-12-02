import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/api";
import { ownerScope } from "@/lib/authz";
import type { SessionUser } from "@/lib/session";

/** Fields safe to return to the client. Never include owner secrets. */
export const projectSelect = {
  id: true,
  name: true,
  slug: true,
  template: true,
  status: true,
  description: true,
  createdAt: true,
  updatedAt: true,
  ownerId: true,
  owner: { select: { phone: true } },
} satisfies Prisma.ProjectSelect;

export function projectWhere(
  user: SessionUser,
  q: { q?: string; scope: "mine" | "all" },
): Prisma.ProjectWhereInput {
  const scope = q.scope === "all" && user.role === "ADMIN" ? {} : { ownerId: user.id };
  return {
    ...scope,
    ...(q.q
      ? {
          OR: [
            { name: { contains: q.q, mode: "insensitive" } },
            { slug: { contains: q.q.toLowerCase() } },
          ],
        }
      : {}),
  };
}

/** Loads a project the user may access, or throws NOT_FOUND (no existence leak to other tenants). */
export async function getAccessibleProject(user: SessionUser, id: string) {
  const project = await prisma.project.findFirst({
    where: { id, ...ownerScope(user) },
    select: projectSelect,
  });
  if (!project) throw new ApiError("NOT_FOUND", "Project not found.");
  return project;
}
