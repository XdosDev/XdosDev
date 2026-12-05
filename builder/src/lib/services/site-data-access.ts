import "server-only";
import { ApiError, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { getAccessibleProject } from "@/lib/services/projects";

/**
 * Who may see a site's customers: the project's owner, or Xdosdev admins (support).
 * Orders exist only on shops, enquiries only on services sites.
 */
export async function siteDataProject(rawId: string, template: "SHOP" | "SERVICES") {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse(rawId));
  if (project.template !== template) {
    throw new ApiError("NOT_FOUND", template === "SHOP" ? "Orders are for online shops." : "Enquiries are for services sites.");
  }
  return { user, project };
}
