"use client";
import { ModuleError } from "@/components/app/module-error";
export default function ProjectWorkspaceError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleError module="This project" {...props} />;
}
