import type { Metadata } from "next";
import { ProjectWorkspace } from "@/components/workspace/project-workspace";

export const metadata: Metadata = { title: "Build" };

export default function ProjectBuildPage() {
  return <ProjectWorkspace />;
}
