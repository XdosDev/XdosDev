import type { Metadata } from "next";
import { ProjectOrders } from "@/components/projects/project-orders";

export const metadata: Metadata = { title: "Orders" };

export default function ProjectOrdersPage() {
  return <ProjectOrders />;
}
