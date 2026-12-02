"use client";

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { useApiQuery } from "@/lib/client/use-api-query";
import type { IntegrationDTO } from "@/lib/client/types";

const STATUS = {
  ok: { label: "Working", variant: "success" },
  not_configured: { label: "Not set up", variant: "secondary" },
  error: { label: "Failing", variant: "destructive" },
} as const;

export function IntegrationsPanel() {
  const { data, loading, error, reload } = useApiQuery<IntegrationDTO[]>("/api/admin/integrations");

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Integrations"
        description="Checks each service key from the server environment. Checks are read-only and free; key values are never shown."
        actions={
          <Button variant="outline" onClick={reload} disabled={loading}>
            <RefreshCw className={loading ? "animate-spin" : undefined} /> {loading ? "Checking…" : "Run checks again"}
          </Button>
        }
      />
      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {loading && !data ? (
        <div className="grid gap-4 md:grid-cols-2" aria-busy="true" aria-label="Checking integrations">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-36 w-full" />
          ))}
        </div>
      ) : data && data.length === 0 ? (
        <Card>
          <EmptyState title="No integrations defined" description="There are no services to check." action={<Button onClick={reload}>Check again</Button>} />
        </Card>
      ) : data ? (
        <div className={`grid gap-4 md:grid-cols-2 ${loading ? "opacity-60" : ""}`}>
          {data.map((i) => {
            const s = STATUS[i.status];
            return (
              <Card key={i.key}>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{i.label}</CardTitle>
                    <Badge variant={s.variant}>{s.label}</Badge>
                  </div>
                  <CardDescription>{i.purpose}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p>{i.message}</p>
                  <p className="text-xs text-muted-foreground">
                    Env: {i.envVars.map((v) => <code key={v} className="mr-1 rounded bg-muted px-1">{v}</code>)}
                    {i.latencyMs !== null && <> · {i.latencyMs} ms</>}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
