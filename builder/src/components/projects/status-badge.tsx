import { Badge } from "@/components/ui/badge";
import type { ProjectStatus } from "@/lib/client/types";

const MAP: Record<ProjectStatus, { label: string; variant: "secondary" | "warning" | "success" | "destructive" | "default" }> = {
  DRAFT: { label: "Draft", variant: "secondary" },
  BUILDING: { label: "Building", variant: "warning" },
  READY: { label: "Ready", variant: "success" },
  PUBLISHED: { label: "Live", variant: "default" },
  FAILED: { label: "Needs attention", variant: "destructive" },
};

export function StatusBadge({ status }: { status: ProjectStatus }) {
  const s = MAP[status];
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

export const TEMPLATE_LABEL = { SHOP: "Online shop", SERVICES: "Services business" } as const;
