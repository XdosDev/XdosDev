import type { Metadata } from "next";
import { ProjectPublish } from "@/components/projects/project-publish";

export const metadata: Metadata = { title: "Publish" };

export default function ProjectPublishPage() {
  return <ProjectPublish />;
}
