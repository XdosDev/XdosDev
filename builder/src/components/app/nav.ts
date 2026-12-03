import type { Role } from "@/lib/client/types";

export type NavItem = { href: string; label: string; icon: "projects" | "credits" | "plug" | "log"; roles: Role[] };

/** Single source of truth for the sidebar. Every page must appear here. */
export const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Build",
    items: [
      { href: "/projects", label: "My projects", icon: "projects", roles: ["OWNER", "ADMIN"] },
      { href: "/credits", label: "Credits", icon: "credits", roles: ["OWNER", "ADMIN"] },
    ],
  },
  {
    section: "Admin",
    items: [
      { href: "/admin/integrations", label: "Integrations", icon: "plug", roles: ["ADMIN"] },
      { href: "/admin/audit-log", label: "Audit log", icon: "log", roles: ["ADMIN"] },
    ],
  },
];
