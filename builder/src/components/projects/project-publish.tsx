"use client";

import { useEffect, useState } from "react";
import { Copy, Download, ExternalLink, Loader2, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/app/empty-state";
import { PaginationBar } from "@/components/app/pagination-bar";
import { apiFetch, errorMessage, type PageMeta } from "@/lib/client/api";
import { useApiQuery } from "@/lib/client/use-api-query";
import type { DeploymentDTO, DeploymentStatus, PublishStateDTO } from "@/lib/client/types";
import { useProject } from "./project-shell";

const STATUS: Record<DeploymentStatus, { label: string; variant: "secondary" | "warning" | "success" | "destructive" }> = {
  QUEUED: { label: "Starting", variant: "warning" },
  RUNNING: { label: "Publishing", variant: "warning" },
  SUCCEEDED: { label: "Published", variant: "success" },
  FAILED: { label: "Didn't publish", variant: "destructive" },
};
const fmt = (d: string) => new Date(d).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
const inProgress = (d: DeploymentDTO | null | undefined) => d?.status === "QUEUED" || d?.status === "RUNNING";

/** Publish tab: put the site online at its own address, re-publish after changes, or take it offline. */
export function ProjectPublish() {
  const { project, setProject } = useProject();
  const base = `/api/projects/${project.id}`;
  const state = useApiQuery<PublishStateDTO>(`${base}/publish`);
  const [page, setPage] = useState(1);
  const history = useApiQuery<DeploymentDTO[], PageMeta>(`${base}/deployments?page=${page}&pageSize=10`);
  const [busy, setBusy] = useState<"publish" | "unpublish" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmOffline, setConfirmOffline] = useState(false);
  const working = inProgress(state.data?.latest);
  const { reload: reloadState } = state;
  const { reload: reloadHistory } = history;

  // While a publish runs, check on it every 2 seconds.
  useEffect(() => {
    if (!working) return;
    const t = setInterval(() => void reloadState(), 2000);
    return () => clearInterval(t);
  }, [working, reloadState]);

  // When a publish finishes, refresh the history and the project's status badge.
  const latestId = state.data?.latest?.id;
  const latestStatus = state.data?.latest?.status;
  const latestStep = state.data?.latest?.step;
  useEffect(() => {
    if (!latestId) return;
    void reloadHistory();
    if (latestStatus === "SUCCEEDED" && project.status !== "PUBLISHED") setProject({ ...project, status: "PUBLISHED" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestId, latestStatus, latestStep]);

  async function publish() {
    setBusy("publish");
    setActionError(null);
    try {
      await apiFetch(`${base}/publish`, { method: "POST" });
      await state.reload();
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function takeOffline() {
    setBusy("unpublish");
    setActionError(null);
    try {
      await apiFetch(`${base}/publish`, { method: "DELETE" });
      setConfirmOffline(false);
      setProject({ ...project, status: "READY" });
      await Promise.all([state.reload(), history.reload()]);
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const s = state.data;
  return (
    <div className="max-w-4xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Your live site</CardTitle>
          <CardDescription>Publishing puts your site online at its own address. Publish again whenever you&apos;ve made changes you want customers to see.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>
                {state.error}{" "}
                <button className="underline" onClick={state.reload}>
                  Try again
                </button>
              </AlertDescription>
            </Alert>
          )}
          {actionError && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          )}

          {state.loading && !s ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading publish status">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-10 w-40" />
            </div>
          ) : s ? (
            <>
              {!s.configured && (
                <Alert>
                  <AlertDescription>Publishing isn&apos;t switched on for Xdosdev yet. Please contact support.</AlertDescription>
                </Alert>
              )}

              {working && s.latest ? (
                <div className="flex items-center gap-3 rounded-md border bg-muted/40 p-4" role="status" aria-live="polite">
                  <Loader2 className="size-5 animate-spin text-primary" />
                  <div>
                    <p className="font-medium">{s.latest.step ?? "Publishing"}…</p>
                    <p className="text-sm text-muted-foreground">This usually takes one to three minutes. You can leave this page.</p>
                  </div>
                </div>
              ) : s.live && s.url ? (
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Your site is online at</p>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all text-lg font-medium text-primary underline-offset-4 hover:underline">
                    {s.url} <ExternalLink className="size-4 shrink-0" />
                  </a>
                  {s.lastPublishedAt && <p className="text-sm text-muted-foreground">Last published {fmt(s.lastPublishedAt)}</p>}
                </div>
              ) : (
                <p className="text-sm">Your site isn&apos;t online yet. Check it in the Build tab&apos;s preview, then publish.</p>
              )}

              {s.latest?.status === "FAILED" && !working && (
                <Alert variant="destructive">
                  <AlertDescription>
                    <strong>The last publish didn&apos;t finish.</strong> {s.latest.message}
                  </AlertDescription>
                </Alert>
              )}
              {s.latest?.status === "SUCCEEDED" && s.latest.message && !working && (
                <Alert>
                  <AlertDescription>{s.latest.message}</AlertDescription>
                </Alert>
              )}

              {project.template === "SHOP" && (
                <p className="text-sm text-muted-foreground">
                  {s.paymentsWillBeOn
                    ? s.live && s.latest?.status === "SUCCEEDED" && s.latest.paymentsOn
                      ? "Online payment (Paystack test mode) is on."
                      : "Online payment (Paystack test mode) will be switched on when you publish."
                    : "Online payment is off: customers order by WhatsApp. Add your Paystack keys in the Payments tab, then publish again, to take payments."}
                </p>
              )}
              {s.paystackWebhookUrl && s.paymentsWillBeOn && <WebhookUrl url={s.paystackWebhookUrl} />}

              <div className="flex flex-wrap gap-2">
                <Button onClick={publish} disabled={!s.configured || working || busy !== null}>
                  {busy === "publish" || working ? <Loader2 className="animate-spin" /> : <Rocket />}
                  {working ? "Publishing…" : s.live ? "Publish changes" : "Publish site"}
                </Button>
                {s.live &&
                  !working &&
                  (confirmOffline ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 p-2">
                      <span className="text-sm">Take the site offline? Your orders and photos are kept.</span>
                      <Button variant="destructive" size="sm" onClick={takeOffline} disabled={busy !== null}>
                        {busy === "unpublish" && <Loader2 className="animate-spin" />} Take offline
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setConfirmOffline(false)} disabled={busy !== null}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button variant="outline" onClick={() => setConfirmOffline(true)} disabled={busy !== null}>
                      Take offline
                    </Button>
                  ))}
              </div>
            </>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>Publish history</CardTitle>
            <CardDescription>Every time this site was published.</CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild disabled={!history.meta?.total}>
            <a href={`${base}/deployments/export`} download>
              <Download /> Export CSV
            </a>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {history.error && (
            <Alert variant="destructive" className="mx-6 mb-4">
              <AlertDescription>
                {history.error}{" "}
                <button className="underline" onClick={history.reload}>
                  Try again
                </button>
              </AlertDescription>
            </Alert>
          )}
          {history.loading && !history.data ? (
            <div className="space-y-2 px-6 pb-6" aria-busy="true" aria-label="Loading publish history">
              {Array.from({ length: 3 }, (_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : history.data && history.data.length > 0 ? (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead>Note</TableHead>
                    <TableHead>Payment</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.data.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{fmt(d.createdAt)}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS[d.status].variant}>{STATUS[d.status].label}</Badge>
                      </TableCell>
                      <TableCell className="max-w-sm text-sm">{inProgress(d) ? (d.step ?? "") : (d.message ?? (d.url ? "Online" : ""))}</TableCell>
                      <TableCell className="text-sm">{d.paymentsOn ? "Paystack (test)" : "WhatsApp only"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {history.meta && <PaginationBar meta={history.meta} onPage={setPage} disabled={history.loading} />}
            </>
          ) : (
            !history.error && (
              <EmptyState
                title="Not published yet"
                description="When you publish your site, each publish is listed here."
                action={
                  <Button onClick={publish} disabled={!s?.configured || working || busy !== null}>
                    <Rocket /> Publish site
                  </Button>
                }
              />
            )
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function WebhookUrl({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-1 rounded-md border p-3 text-sm">
      <p>
        In Paystack, go to <strong>Settings → API Keys &amp; Webhooks</strong> and set the <strong>Test Webhook URL</strong> to:
      </p>
      <div className="flex items-center gap-2">
        <code className="break-all rounded bg-muted px-2 py-1">{url}</code>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            void navigator.clipboard?.writeText(url).then(() => setCopied(true));
          }}
          aria-label="Copy webhook address"
        >
          <Copy /> {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="text-muted-foreground">Paystack uses it to confirm payments even if a customer closes the page.</p>
    </div>
  );
}
