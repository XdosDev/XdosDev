import type { Metadata } from "next";
import { IntegrationsPanel } from "@/components/admin/integrations-panel";

export const metadata: Metadata = { title: "Integrations" };

export default function IntegrationsPage() {
  return <IntegrationsPanel />;
}
