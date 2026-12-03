import type { Metadata } from "next";
import { ProjectHistory } from "@/components/workspace/project-history";

export const metadata: Metadata = { title: "Project history" };

export default function ProjectHistoryPage() {
  return <ProjectHistory />;
}
