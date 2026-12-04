import type { Metadata } from "next";
import { ProjectPhotos } from "@/components/projects/project-photos";

export const metadata: Metadata = { title: "Photos" };

export default function ProjectPhotosPage() {
  return <ProjectPhotos />;
}
