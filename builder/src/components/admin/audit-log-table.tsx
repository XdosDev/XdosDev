"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/app/page-header";
import { PaginationBar } from "@/components/app/pagination-bar";
import { EmptyState } from "@/components/app/empty-state";
import { useApiQuery } from "@/lib/client/use-api-query";
import type { PageMeta } from "@/lib/client/api";
import type { AuditLogDTO } from "@/lib/client/types";
import { maskPhone } from "@/lib/phone";

const ENTITY_TYPES = ["User", "Project", "AuditLog"];
const PAGE_SIZE = 50;

export function AuditLogTable() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const filters = useMemo(() => {
    const p = new URLSearchParams();
    if (action) p.set("action", action);
    if (entityType) p.set("entityType", entityType);
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    return p;
  }, [action, entityType, from, to]);
  const dateError = from && to && from > to ? "The 'from' date must be before the 'to' date." : null;

  const url = dateError ? null : `/api/admin/audit-logs?${filters}&page=${page}&pageSize=${PAGE_SIZE}`;
  const { data, meta, loading, error, reload } = useApiQuery<AuditLogDTO[], PageMeta & { actions: string[] }>(url);
  const hasFilters = filters.toString() !== "";

  function update(setter: (v: string) => void) {
    return (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setter(e.target.value);
      setPage(1);
    };
  }

  return (
    <div>
      <PageHeader
        title="Audit log"
        description="Who did what, when and from where. Kept for every create, update and delete of important data."
        actions={
          <Button variant="outline" asChild>
            <a href={`/api/admin/audit-logs/export?${filters}`} download aria-disabled={Boolean(dateError)}>
              <Download /> Export CSV
            </a>
          </Button>
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <Label htmlFor="f-action">Action</Label>
          <NativeSelect id="f-action" value={action} onChange={update(setAction)}>
            <option value="">All actions</option>
            {(meta?.actions ?? []).map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-entity">Record type</Label>
          <NativeSelect id="f-entity" value={entityType} onChange={update(setEntityType)}>
            <option value="">All types</option>
            {ENTITY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-from">From</Label>
          <Input id="f-from" type="date" value={from} onChange={update(setFrom)} aria-invalid={Boolean(dateError)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-to">To</Label>
          <Input id="f-to" type="date" value={to} onChange={update(setTo)} aria-invalid={Boolean(dateError)} />
        </div>
      </div>
      {(dateError || error) && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription className="flex items-center justify-between gap-4">
            <span>{dateError ?? error}</span>
            {!dateError && (
              <Button size="sm" variant="outline" onClick={reload}>
                Retry
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}
      <Card>
        {loading && !data ? (
          <div className="space-y-3 p-4" aria-busy="true" aria-label="Loading audit log">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : data && data.length === 0 ? (
          <EmptyState
            title="No records found"
            description={hasFilters ? "No activity matches these filters." : "Activity will appear here as people sign in and change projects."}
            action={
              hasFilters ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setAction("");
                    setEntityType("");
                    setFrom("");
                    setTo("");
                    setPage(1);
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                <Button variant="outline" onClick={reload}>
                  Refresh
                </Button>
              )
            }
          />
        ) : data ? (
          <div className={loading ? "opacity-60" : undefined}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Who</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead className="hidden md:table-cell">Record</TableHead>
                  <TableHead className="hidden lg:table-cell">IP</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {new Date(r.createdAt).toLocaleString("en-NG", { dateStyle: "short", timeStyle: "medium" })}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {r.actor ? `${maskPhone(r.actor.phone)}${r.actor.role === "ADMIN" ? " (admin)" : ""}` : "System"}
                    </TableCell>
                    <TableCell>
                      <code className="rounded bg-muted px-1 text-xs">{r.action}</code>
                    </TableCell>
                    <TableCell className="hidden max-w-xs truncate text-muted-foreground md:table-cell" title={r.entityId ?? undefined}>
                      {r.entityType}
                      {r.entityId ? ` · ${r.entityId.slice(0, 8)}` : ""}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground lg:table-cell">{r.ip ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {meta && <PaginationBar meta={meta} onPage={setPage} disabled={loading} />}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
