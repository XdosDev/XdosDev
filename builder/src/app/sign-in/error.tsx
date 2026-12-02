"use client";
import { ModuleError } from "@/components/app/module-error";
export default function SignInError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleError module="Sign-in" {...props} />;
}
