"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/app/empty-state";
import { PaginationBar } from "@/components/app/pagination-bar";
import { useProject } from "@/components/projects/project-shell";
import { useApiQuery } from "@/lib/client/use-api-query";
import type { PageMeta } from "@/lib/client/api";
import type { AgentRunDTO, AgentRunStatus } from "@/lib/client/types";
import Link from "next/link";

const STATUS: Record<AgentRunStatus, { label: string; variant: "secondary" | "warning" | "success" | "destructive" }> = {
  RUNNING: { label: "Working", variant: "warning" },
  SUCCEEDED: { label: "Done", variant: "success" },
  FAILED: { label: "Didn't finish", variant: "destructive" },
  CANCELLED: { label: "Stopped", variant: "secondary" },
  LIMIT_REACHED: { label: "Hit a limit", variant: "destructive" },
};

const fmt = (d: string) => new Date(d).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });

/** History tab: every request the owner sent the AI, newest first. */
export function ProjectHistory() {
  const { project } = useProject();
  const [page, setPage] = useState(1);
  const { data, meta, loading, error, reload } = useApiQuery<AgentRunDTO[], PageMeta>(`/api/projects/${project.id}/runs?page=${page}&pageSize=20`);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Every request you&apos;ve sent the AI for this site.</p>
        <Button variant="outline" size="sm" asChild disabled={!meta?.total}>
          <a href={`/api/projects/${project.id}/runs/export`} download>
            <Download /> Export CSV
          </a>
        </Button>
      </div>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>
            {error}{" "}
            <button className="underline" onClick={reload}>
              Retry
            </button>
          </AlertDescription>
        </Alert>
      )}
      <Card>
        {loading && !data ? (
          <div className="space-y-2 p-4" aria-busy="true" aria-label="Loading history">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : !data || data.length === 0 ? (
          <EmptyState
            title="No requests yet"
            description="When you ask the AI to build or change your site, each request shows here."
            action={
              <Button asChild>
                <Link href={`/projects/${project.id}`}>Start building</Link>
              </Button>
            }
          />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Your request</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead className="text-right">Credits</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{fmt(r.startedAt)}</TableCell>
                    <TableCell className="max-w-md">
                      <p className="line-clamp-2">{r.prompt}</p>
                      {r.error && <p className="mt-1 text-xs text-destructive">{r.error}</p>}
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge>
                    </TableCell>
                    <TableCell className="text-right">{r.creditsCharged}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {meta && <PaginationBar meta={meta} onPage={setPage} disabled={loading} />}
          </>
        )}
      </Card>
    </div>
  );
}
