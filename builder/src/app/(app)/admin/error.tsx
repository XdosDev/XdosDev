"use client";
import { ModuleError } from "@/components/app/module-error";
export default function AdminError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleError module="Admin" {...props} />;
}
