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

export type AgentRunStatus = "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED" | "LIMIT_REACHED";

export type AgentRunDTO = {
  id: string;
  status: AgentRunStatus;
  prompt: string;
  steps: number;
  creditsCharged: number;
  costMicros: number;
  stopReason: string | null;
  error: string | null;
  cancelRequested: boolean;
  startedAt: string;
  finishedAt: string | null;
};

export type ChatItemDTO =
  | { id: string; kind: "user" | "assistant"; text: string; at: string }
  | { id: string; kind: "activity"; label: string; detail: string | null; status: "working" | "done" | "problem"; at: string };

export type ChatDTO = {
  items: ChatItemDTO[];
  activeRun: AgentRunDTO | null;
  lastRun: AgentRunDTO | null;
  credits: number;
  creditsPerPrompt: number;
  aiReady: boolean;
  templateSupported: boolean;
};

export type ChatMeta = { hasMore: boolean; oldestSeq: number | null };

export type SandboxDTO = {
  configured: boolean;
  status: "NONE" | "STARTING" | "RUNNING" | "ERROR";
  previewUrl: string | null;
  error: string | null;
};

export type CreditReason = "SIGNUP_GRANT" | "PROMPT" | "PROMPT_REFUND";

export type CreditsDTO = {
  balance: number;
  perPrompt: number;
  todayUsedPercent: number;
  entries: { id: string; delta: number; reason: CreditReason; createdAt: string; runId: string | null }[];
};

export type PaymentSettingsDTO = {
  configured: boolean;
  /** False when Xdosdev's encryption key isn't set, so keys can't be saved yet. */
  canSave: boolean;
  /** Only the project's owner may change keys. */
  canEdit: boolean;
  settings: { mode: "TEST" | "LIVE"; publicKey: string; secretKeyLast4: string; updatedAt: string; updatedBy: { phone: string } | null } | null;
};

export type PhotoDTO = {
  id: string;
  key: string;
  contentType: string;
  sizeBytes: number;
  label: string;
  /** Address on the generated site, e.g. /api/photos/<key>. */
  siteUrl: string;
  createdAt: string;
  updatedAt: string;
};

export type DeploymentStatus = "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED";

export type DeploymentDTO = {
  id: string;
  status: DeploymentStatus;
  /** The step in progress, in plain words. */
  step: string | null;
  url: string | null;
  /** Why it failed, or a note when it succeeded. */
  message: string | null;
  paymentsOn: boolean;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  startedBy: { phone: string } | null;
};

export type PublishStateDTO = {
  configured: boolean;
  live: boolean;
  url: string | null;
  lastPublishedAt: string | null;
  latest: DeploymentDTO | null;
  paymentsWillBeOn: boolean;
  paystackWebhookUrl: string | null;
};
