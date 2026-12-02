"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** Shared body for per-module error boundaries: one module failing never takes down the app. */
export function ModuleError({ module, error, reset }: { module: string; error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(`[${module}] render error`, error);
  }, [module, error]);
  return (
    <div className="mx-auto max-w-xl p-6">
      <Alert variant="destructive">
        <AlertTriangle className="size-4" />
        <AlertTitle>{module} couldn&apos;t load</AlertTitle>
        <AlertDescription>
          <p>Something went wrong showing this page. The rest of Xdosdev still works.</p>
          {error.digest && <p className="mt-1 text-xs opacity-80">Reference: {error.digest}</p>}
          <Button variant="outline" size="sm" className="mt-3" onClick={reset}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
}
