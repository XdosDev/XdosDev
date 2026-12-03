"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, Loader2, Monitor, Play, RotateCw, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/app/empty-state";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { useApiQuery } from "@/lib/client/use-api-query";
import type { SandboxDTO } from "@/lib/client/types";
import { cn } from "@/lib/utils";

/** Live preview of the project's sandbox (Vite dev server inside E2B). */
export function PreviewPanel({ projectId, version, aiWorking }: { projectId: string; version: number; aiWorking: boolean }) {
  const { data, loading, error, reload } = useApiQuery<SandboxDTO>(`/api/projects/${projectId}/sandbox`);
  const [override, setOverride] = useState<SandboxDTO | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [frameKey, setFrameKey] = useState(0);
  const [phone, setPhone] = useState(false);
  const lastVersion = useRef(version);
  const lastWorking = useRef(aiWorking);

  // The agent starts the sandbox itself; refresh status when it starts or finishes work.
  useEffect(() => {
    if (lastVersion.current !== version || lastWorking.current !== aiWorking) {
      lastVersion.current = version;
      lastWorking.current = aiWorking;
      void reload();
    }
  }, [version, aiWorking, reload]);

  const state = override && (!data || data.status !== "RUNNING") ? override : data;

  async function start() {
    setStarting(true);
    setStartError(null);
    try {
      const res = await apiFetch<SandboxDTO>(`/api/projects/${projectId}/sandbox`, { method: "POST" });
      setOverride(res.data);
      await reload();
    } catch (err) {
      setStartError(errorMessage(err));
    } finally {
      setStarting(false);
    }
  }

  let body: React.ReactNode;
  if (loading && !state) {
    body = <Skeleton className="m-4 h-[calc(100%-2rem)] min-h-64" aria-label="Loading preview" />;
  } else if (!state) {
    body = (
      <EmptyState
        title="Couldn't check the preview"
        description={error ?? "Please try again."}
        action={<Button variant="outline" onClick={reload}>Retry</Button>}
      />
    );
  } else if (!state.configured) {
    body = (
      <EmptyState
        title="Live preview isn't switched on yet"
        description="Xdosdev is setting up the preview service. Your project details are saved."
      />
    );
  } else if (state.status === "RUNNING" && state.previewUrl) {
    body = (
      <div className={cn("h-full overflow-auto bg-muted/40", phone && "flex justify-center p-4")}>
        <iframe
          key={`${frameKey}:${version}`}
          src={state.previewUrl}
          title="Live preview of your site"
          className={cn("h-full w-full border-0 bg-white", phone && "h-[740px] w-[375px] rounded-xl border shadow")}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
        />
      </div>
    );
  } else if (starting || state.status === "STARTING" || (aiWorking && state.status !== "ERROR")) {
    body = (
      <div className="flex h-full min-h-64 flex-col items-center justify-center gap-3 text-sm text-muted-foreground" role="status">
        <Loader2 className="size-6 animate-spin" />
        Starting your preview… this can take up to a minute.
      </div>
    );
  } else {
    body = (
      <EmptyState
        title={state.status === "ERROR" ? "The preview stopped" : "See your site here"}
        description={
          state.status === "ERROR"
            ? "Something went wrong starting the preview. Your work is saved — start it again."
            : "Start the live preview to see your site as customers will, or send the AI a message and it will start automatically."
        }
        action={
          <Button onClick={start} disabled={starting}>
            <Play /> Start preview
          </Button>
        }
      />
    );
  }

  return (
    <section className="flex h-[70vh] flex-col rounded-lg border bg-card lg:h-full" aria-label="Preview">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-1.5">
        <span className="text-xs text-muted-foreground">Preview{aiWorking ? " — updating as the AI works" : ""}</span>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="size-8" aria-label={phone ? "Show desktop size" : "Show phone size"} aria-pressed={phone} onClick={() => setPhone((p) => !p)}>
            {phone ? <Monitor /> : <Smartphone />}
          </Button>
          <Button variant="ghost" size="icon" className="size-8" aria-label="Reload preview" disabled={!state?.previewUrl} onClick={() => setFrameKey((k) => k + 1)}>
            <RotateCw />
          </Button>
          {state?.previewUrl ? (
            <Button variant="ghost" size="icon" className="size-8" asChild>
              <a href={state.previewUrl} target="_blank" rel="noopener noreferrer" aria-label="Open preview in a new tab">
                <ExternalLink />
              </a>
            </Button>
          ) : (
            <Button variant="ghost" size="icon" className="size-8" aria-label="Open preview in a new tab" disabled>
              <ExternalLink />
            </Button>
          )}
        </div>
      </div>
      {startError && (
        <Alert variant="destructive" className="m-3">
          <AlertDescription>{startError}</AlertDescription>
        </Alert>
      )}
      <div className="min-h-0 flex-1">{body}</div>
    </section>
  );
}
