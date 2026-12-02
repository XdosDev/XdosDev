"use client";
import { ModuleError } from "@/components/app/module-error";
export default function ProjectsError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleError module="Projects" {...props} />;
}
