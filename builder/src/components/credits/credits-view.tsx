"use client";

import Link from "next/link";
import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { PaginationBar } from "@/components/app/pagination-bar";
import { useApiQuery } from "@/lib/client/use-api-query";
import type { PageMeta } from "@/lib/client/api";
import type { CreditReason, CreditsDTO } from "@/lib/client/types";
import { cn } from "@/lib/utils";

const REASON: Record<CreditReason, string> = {
  SIGNUP_GRANT: "Free welcome credits",
  PROMPT: "AI request",
  PROMPT_REFUND: "Refund — the AI didn't get to work",
};

export function CreditsView() {
  const [page, setPage] = useState(1);
  const { data, meta, loading, error, reload } = useApiQuery<CreditsDTO, PageMeta>(`/api/credits?page=${page}&pageSize=20`);

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Credits"
        description="Each message you send the AI uses credits. Paid top-ups arrive soon."
        actions={
          <Button variant="outline" asChild>
            <a href="/api/credits/export" download>
              <Download /> Export CSV
            </a>
          </Button>
        }
      />
      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>
            {error}{" "}
            <button className="underline" onClick={reload}>
              Retry
            </button>
          </AlertDescription>
        </Alert>
      )}
      {loading && !data ? (
        <div aria-busy="true" aria-label="Loading credits" className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : data ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardDescription>Credits left</CardDescription>
                <CardTitle className="text-3xl">{data.balance}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                One message to the AI uses {data.perPrompt} credit{data.perPrompt === 1 ? "" : "s"}.
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>Today&apos;s AI use</CardDescription>
                <CardTitle className="text-3xl">{data.todayUsedPercent}%</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-2 rounded-full bg-muted" role="progressbar" aria-valuenow={data.todayUsedPercent} aria-valuemin={0} aria-valuemax={100} aria-label="Today's AI use">
                  <div className={cn("h-2 rounded-full", data.todayUsedPercent >= 90 ? "bg-destructive" : "bg-primary")} style={{ width: `${data.todayUsedPercent}%` }} />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">There&apos;s a daily limit to keep costs safe. It resets at midnight, Lagos time.</p>
              </CardContent>
            </Card>
          </div>
          <Card>
            {data.entries.length === 0 ? (
              <EmptyState
                title="No credit activity yet"
                description="Your free credits and each AI request will show here."
                action={
                  <Button asChild>
                    <Link href="/projects">Go to my projects</Link>
                  </Button>
                }
              />
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>What</TableHead>
                      <TableHead className="text-right">Credits</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.entries.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell className="whitespace-nowrap text-muted-foreground">
                          {new Date(e.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
                        </TableCell>
                        <TableCell>{REASON[e.reason]}</TableCell>
                        <TableCell className={cn("text-right font-medium", e.delta > 0 ? "text-success" : "")}>
                          {e.delta > 0 ? `+${e.delta}` : e.delta}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {meta && <PaginationBar meta={meta} onPage={setPage} disabled={loading} />}
              </>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}
