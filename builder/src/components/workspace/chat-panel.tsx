"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowUp, Check, Loader2, Square, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { FieldError } from "@/components/ui/field-error";
import { apiFetch, ApiClientError, errorMessage } from "@/lib/client/api";
import type { ChatDTO, ChatItemDTO, ChatMeta } from "@/lib/client/types";
import { startRunSchema } from "@/lib/validation/agent";
import { cn } from "@/lib/utils";

const PROMPT_EXAMPLE = {
  SHOP: "Add my 5 best-selling products",
  SERVICES: "Add our services and opening hours",
} as const;

const POLL_MS = 1500;

const EXAMPLES = [
  "Build my shop's home page with my products, prices in naira and a WhatsApp order button.",
  "Make the colours green and white and add our opening hours to the top of the page.",
  "Add a section that tells customers we deliver anywhere in Lagos within 48 hours.",
];

const RUN_ENDED: Record<string, string> = {
  FAILED: "The AI couldn't finish this request.",
  CANCELLED: "You stopped this request.",
  LIMIT_REACHED: "The AI stopped because it reached a limit.",
};

export function ChatPanel({
  projectId,
  template,
  onRunFinished,
  onWorkingChange,
}: {
  projectId: string;
  template: keyof typeof PROMPT_EXAMPLE;
  onRunFinished: () => void;
  onWorkingChange: (working: boolean) => void;
}) {
  const { chat, meta, setMeta, loadError, setLoadError, refresh, running } = useChat(projectId, onRunFinished, onWorkingChange);
  const [older, setOlder] = useState<ChatItemDTO[]>([]);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [promptError, setPromptError] = useState<string | undefined>();
  const [sendError, setSendError] = useState<{ message: string; noCredits: boolean } | null>(null);
  const [sending, setSending] = useState(false);
  const [stopping, setStopping] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const itemCount = (chat?.items.length ?? 0) + older.length;
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [itemCount, running]);

  async function loadOlder() {
    const before = meta?.oldestSeq;
    if (!before) return;
    setLoadingOlder(true);
    try {
      const res = await apiFetch<ChatDTO, ChatMeta>(`/api/projects/${projectId}/chat?beforeSeq=${before}`);
      setOlder((o) => [...res.data.items, ...o]);
      setMeta(res.meta);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoadingOlder(false);
    }
  }

  async function send(text: string) {
    setSendError(null);
    const parsed = startRunSchema.safeParse({ prompt: text });
    if (!parsed.success) {
      setPromptError(parsed.error.issues[0]?.message);
      return;
    }
    setPromptError(undefined);
    setSending(true);
    try {
      await apiFetch(`/api/projects/${projectId}/runs`, { method: "POST", json: parsed.data });
      setPrompt("");
      setStopping(false);
      refresh();
    } catch (err) {
      const noCredits = err instanceof ApiClientError && (err.details as { reason?: string } | undefined)?.reason === "NO_CREDITS";
      if (err instanceof ApiClientError && err.fieldErrors.prompt) setPromptError(err.fieldErrors.prompt);
      else setSendError({ message: errorMessage(err), noCredits });
    } finally {
      setSending(false);
    }
  }

  async function stop() {
    const id = chat?.activeRun?.id;
    if (!id) return;
    setStopping(true);
    try {
      await apiFetch(`/api/projects/${projectId}/runs/${id}/cancel`, { method: "POST" });
      refresh();
    } catch (err) {
      setSendError({ message: errorMessage(err), noCredits: false });
      setStopping(false);
    }
  }

  if (!chat) {
    return (
      <PanelFrame>
        {loadError ? (
          <div className="p-4">
            <Alert variant="destructive">
              <AlertDescription>
                {loadError}
                <Button variant="outline" size="sm" className="mt-2 block" onClick={refresh}>
                  Retry
                </Button>
              </AlertDescription>
            </Alert>
          </div>
        ) : (
          <div className="space-y-3 p-4" aria-busy="true" aria-label="Loading chat">
            <Skeleton className="ml-auto h-12 w-3/4" />
            <Skeleton className="h-20 w-5/6" />
            <Skeleton className="h-6 w-1/2" />
          </div>
        )}
      </PanelFrame>
    );
  }

  const items = [...older, ...chat.items];
  const blocked = !chat.aiReady || !chat.templateSupported;
  const disabled = sending || running || blocked;
  const ended = !running && chat.lastRun && RUN_ENDED[chat.lastRun.status];

  return (
    <PanelFrame>
      <div className="flex items-center justify-between border-b px-4 py-2 text-xs text-muted-foreground">
        <span>Chat with the AI builder</span>
        <Link href="/credits" className="hover:text-foreground">
          {chat.credits} credit{chat.credits === 1 ? "" : "s"} left
        </Link>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {meta?.hasMore && (
          <div className="text-center">
            <Button variant="ghost" size="sm" onClick={loadOlder} disabled={loadingOlder}>
              {loadingOlder ? "Loading…" : "Show earlier messages"}
            </Button>
          </div>
        )}

        {items.length === 0 ? (
          <div className="space-y-3 py-6 text-center">
            <p className="font-medium">Tell the AI what you want</p>
            <p className="text-sm text-muted-foreground">Describe your business and your site in plain words. Try one of these:</p>
            <div className="space-y-2">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  disabled={disabled}
                  onClick={() => setPrompt(ex)}
                  className="block w-full rounded-md border bg-background px-3 py-2 text-left text-sm hover:bg-accent disabled:opacity-50"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        ) : (
          items.map((item) => <ChatRow key={item.id} item={item} />)
        )}

        {running && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="size-4 animate-spin" />
            {chat.activeRun?.cancelRequested ? "Stopping after this step…" : "The AI is working on your site…"}
          </div>
        )}
        {ended && (
          <Alert variant={chat.lastRun!.status === "CANCELLED" ? "default" : "destructive"}>
            <AlertDescription>
              {ended}
              {chat.lastRun!.error && ` ${chat.lastRun!.error}`}
            </AlertDescription>
          </Alert>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        className="space-y-2 border-t p-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void send(prompt);
        }}
      >
        {!chat.aiReady && (
          <Alert>
            <AlertDescription>The AI builder isn&apos;t switched on yet. Xdosdev is setting it up.</AlertDescription>
          </Alert>
        )}
        {chat.aiReady && !chat.templateSupported && (
          <Alert>
            <AlertDescription>Building this kind of site isn&apos;t available yet.</AlertDescription>
          </Alert>
        )}
        {sendError && (
          <Alert variant="destructive">
            <AlertTriangle className="size-4" />
            <AlertDescription>
              {sendError.message}{" "}
              {sendError.noCredits && (
                <Link href="/credits" className="underline">
                  See your credits
                </Link>
              )}
            </AlertDescription>
          </Alert>
        )}
        <Textarea
          aria-label="Message to the AI builder"
          placeholder={running ? "Wait for the AI to finish…" : `Describe what you want, e.g. “${PROMPT_EXAMPLE[template]}”`}
          value={prompt}
          rows={3}
          maxLength={4000}
          disabled={disabled}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (!disabled) void send(prompt);
            }
          }}
          aria-invalid={Boolean(promptError)}
          aria-describedby={promptError ? "prompt-error" : undefined}
        />
        <FieldError id="prompt-error" message={promptError} />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            Each message uses {chat.creditsPerPrompt} credit{chat.creditsPerPrompt === 1 ? "" : "s"}.
          </span>
          {running ? (
            <Button type="button" variant="outline" size="sm" onClick={stop} disabled={stopping || chat.activeRun?.cancelRequested}>
              <Square /> {stopping || chat.activeRun?.cancelRequested ? "Stopping…" : "Stop"}
            </Button>
          ) : (
            <Button type="submit" size="sm" disabled={disabled || prompt.trim().length === 0}>
              {sending ? <Loader2 className="animate-spin" /> : <ArrowUp />} {sending ? "Sending…" : "Send"}
            </Button>
          )}
        </div>
      </form>
    </PanelFrame>
  );
}

/** Loads the chat and polls it while the AI is working. `refresh()` fetches again now. */
function useChat(projectId: string, onRunFinished: () => void, onWorkingChange: (working: boolean) => void) {
  const [chat, setChat] = useState<ChatDTO | null>(null);
  const [meta, setMeta] = useState<ChatMeta | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const activeRunId = useRef<string | null>(null);
  const callbacks = useRef({ onRunFinished, onWorkingChange });
  useEffect(() => {
    callbacks.current = { onRunFinished, onWorkingChange };
  }, [onRunFinished, onWorkingChange]);

  const running = Boolean(chat?.activeRun);

  useEffect(() => {
    let alive = true;
    const fetchOnce = () =>
      apiFetch<ChatDTO, ChatMeta>(`/api/projects/${projectId}/chat`).then(
        (res) => {
          if (!alive) return;
          const wasRunning = activeRunId.current;
          activeRunId.current = res.data.activeRun?.id ?? null;
          if (wasRunning && !res.data.activeRun) callbacks.current.onRunFinished();
          callbacks.current.onWorkingChange(Boolean(res.data.activeRun));
          setChat(res.data);
          setMeta((m) => m ?? res.meta);
          setLoadError(null);
        },
        (err: unknown) => {
          if (alive) setLoadError(errorMessage(err));
        },
      );
    void fetchOnce();
    const t = running ? setInterval(() => void fetchOnce(), POLL_MS) : undefined;
    return () => {
      alive = false;
      if (t) clearInterval(t);
    };
  }, [projectId, running, nonce]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  return { chat, meta, setMeta, loadError, setLoadError, refresh, running };
}

function PanelFrame({ children }: { children: React.ReactNode }) {
  return <section className="flex h-[70vh] flex-col rounded-lg border bg-card lg:h-full">{children}</section>;
}

function ChatRow({ item }: { item: ChatItemDTO }) {
  if (item.kind === "activity") {
    const Icon = item.status === "working" ? Loader2 : item.status === "problem" ? Wrench : Check;
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className={cn("size-3.5", item.status === "working" && "animate-spin", item.status === "done" && "text-success")} />
        <span>{item.label}</span>
      </div>
    );
  }
  const mine = item.kind === "user";
  return (
    <div className={cn("flex", mine && "justify-end")}>
      <p
        className={cn(
          "max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm",
          mine ? "bg-primary text-primary-foreground" : "bg-muted",
        )}
      >
        {item.text}
      </p>
    </div>
  );
}
