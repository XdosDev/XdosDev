import type { Metadata } from "next";
import { ProjectEnquiries } from "@/components/projects/project-enquiries";

export const metadata: Metadata = { title: "Enquiries" };

export default function ProjectEnquiriesPage() {
  return <ProjectEnquiries />;
}
