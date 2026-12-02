export type Role = "OWNER" | "ADMIN";
export type ProjectTemplate = "SHOP" | "SERVICES";
export type ProjectStatus = "DRAFT" | "BUILDING" | "READY" | "PUBLISHED" | "FAILED";

export type ProjectDTO = {
  id: string;
  name: string;
  slug: string;
  template: ProjectTemplate;
  status: ProjectStatus;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  ownerId: string;
  owner: { phone: string };
};

export type AuditLogDTO = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  ip: string | null;
  userAgent: string | null;
  metadata: unknown;
  createdAt: string;
  actor: { id: string; phone: string; role: Role } | null;
};

export type IntegrationDTO = {
  key: string;
  label: string;
  purpose: string;
  envVars: string[];
  status: "ok" | "not_configured" | "error";
  message: string;
  checkedAt: string;
  latencyMs: number | null;
};
