import * as React from "react";
import { cn } from "@/lib/utils";

/** Native <select> styled like shadcn inputs — accessible and works well on low-end phones. */
export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 md:text-sm",
        className,
      )}
      {...props}
    />
  );
}
