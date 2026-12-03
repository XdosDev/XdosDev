"use client";
import { ModuleError } from "@/components/app/module-error";
export default function CreditsError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleError module="Credits" {...props} />;
}
