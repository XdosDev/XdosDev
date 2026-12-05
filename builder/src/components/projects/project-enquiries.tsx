"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/app/empty-state";
import { PaginationBar } from "@/components/app/pagination-bar";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { useApiQuery } from "@/lib/client/use-api-query";
import { formatDateTime } from "@/lib/client/format";
import type { EnquiryDetailDTO, EnquiryRowDTO, EnquiryStatusValue, SiteListMeta } from "@/lib/client/types";
import { useProject } from "./project-shell";

const STATUS: Record<EnquiryStatusValue, { label: string; variant: "secondary" | "warning" | "success" }> = {
  new: { label: "New", variant: "warning" },
  contacted: { label: "Contacted", variant: "secondary" },
  closed: { label: "Closed", variant: "success" },
};
const TIME: Record<string, string> = { morning: "Morning", afternoon: "Afternoon", evening: "Evening" };

/** Enquiries tab (services sites): booking requests and enquiries from the published site. */
export function ProjectEnquiries() {
  const { project } = useProject();
  const base = `/api/projects/${project.id}/enquiries`;
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"" | EnquiryStatusValue>("");
  const [open, setOpen] = useState<string | null>(null);
  const filter = status ? `&status=${status}` : "";
  const { data, meta, loading, error, reload } = useApiQuery<EnquiryRowDTO[], SiteListMeta>(`${base}?page=${page}&pageSize=20${filter}`);

  return (
    <div className="max-w-5xl space-y-6">
      {open && <EnquiryDetail base={base} reference={open} onClose={() => setOpen(null)} onChanged={reload} />}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-end justify-between gap-3">
          <div>
            <CardTitle>Enquiries</CardTitle>
            <CardDescription>Bookings and enquiries sent from your published site, newest first. They contain personal details: keep them private.</CardDescription>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor="enquiry-status">Show</Label>
              <NativeSelect
                id="enquiry-status"
                className="w-40"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as "" | EnquiryStatusValue);
                  setPage(1);
                }}
              >
                <option value="">All</option>
                {(Object.keys(STATUS) as EnquiryStatusValue[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS[s].label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <Button variant="outline" asChild disabled={!meta?.total}>
              <a href={`${base}/export${status ? `?status=${status}` : ""}`} download>
                <Download /> Export CSV
              </a>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {error && (
            <Alert variant="destructive" className="mx-6 mb-4">
              <AlertDescription>
                {error}{" "}
                <button className="underline" onClick={reload}>
                  Try again
                </button>
              </AlertDescription>
            </Alert>
          )}
          {loading && !data ? (
            <div className="space-y-2 px-6 pb-6" aria-busy="true" aria-label="Loading enquiries">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : data && data.length > 0 ? (
            <>
              <Table className={loading ? "opacity-60" : ""}>
                <TableHeader>
                  <TableRow>
                    <TableHead>Received</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Service</TableHead>
                    <TableHead>Preferred</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map((e) => (
                    <TableRow key={e.reference}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(e.createdAt)}</TableCell>
                      <TableCell>{e.name}</TableCell>
                      <TableCell>{e.serviceName ?? "General enquiry"}</TableCell>
                      <TableCell className="whitespace-nowrap">{[e.preferredDate, e.timeOfDay ? TIME[e.timeOfDay] : null].filter(Boolean).join(", ") || "—"}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS[e.status]?.variant ?? "secondary"}>{STATUS[e.status]?.label ?? e.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => setOpen(e.reference)} aria-label={`View enquiry ${e.reference}`}>
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {meta && <PaginationBar meta={meta} onPage={setPage} disabled={loading} />}
            </>
          ) : (
            !error &&
            (meta && !meta.published ? (
              <EmptyState
                title="Your site isn't published yet"
                description="Enquiries appear here once people can reach you through your live site."
                action={
                  <Button asChild>
                    <Link href={`/projects/${project.id}/publish`}>Publish your site</Link>
                  </Button>
                }
              />
            ) : status ? (
              <EmptyState
                title="No enquiries with this status"
                description="Try another filter to see the rest."
                action={
                  <Button variant="outline" onClick={() => setStatus("")}>
                    Show all enquiries
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="No enquiries yet"
                description="When someone sends a booking or enquiry from your live site, it shows here."
                action={
                  <Button asChild>
                    <Link href={`/projects/${project.id}/publish`}>See your site&apos;s address</Link>
                  </Button>
                }
              />
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function EnquiryDetail({ base, reference, onClose, onChanged }: { base: string; reference: string; onClose: () => void; onChanged: () => void }) {
  const { data: e, loading, error, reload } = useApiQuery<EnquiryDetailDTO>(`${base}/${reference}`);
  const [saving, setSaving] = useState<EnquiryStatusValue | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function setStatus(status: EnquiryStatusValue) {
    setSaving(status);
    setSaveError(null);
    try {
      await apiFetch(`${base}/${reference}`, { method: "PATCH", json: { status } });
      await reload();
      onChanged();
    } catch (err) {
      setSaveError(errorMessage(err));
    } finally {
      setSaving(null);
    }
  }

  return (
    <Card className="border-primary/40">
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>Enquiry {reference}</CardTitle>
          {e && <CardDescription>Received {formatDateTime(e.createdAt)}</CardDescription>}
        </div>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close enquiry">
          <X />
        </Button>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>
              {error}{" "}
              <button className="underline" onClick={reload}>
                Try again
              </button>
            </AlertDescription>
          </Alert>
        )}
        {loading && !e ? (
          <div className="space-y-2" aria-busy="true" aria-label="Loading enquiry">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : e ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="font-medium">From</p>
                <p>{e.name}</p>
                <p>
                  <a className="underline" href={`tel:${e.phone}`}>
                    {e.phone}
                  </a>
                </p>
                {e.email && (
                  <p>
                    <a className="underline" href={`mailto:${e.email}`}>
                      {e.email}
                    </a>
                  </p>
                )}
              </div>
              <div>
                <p className="font-medium">Request</p>
                <p>{e.serviceName ?? "General enquiry"}</p>
                {(e.preferredDate || e.timeOfDay) && <p>Preferred: {[e.preferredDate, e.timeOfDay ? TIME[e.timeOfDay] : null].filter(Boolean).join(", ")}</p>}
              </div>
            </div>
            {e.message && <p className="whitespace-pre-line rounded-md bg-muted/50 p-3">{e.message}</p>}
            <p className="text-xs text-muted-foreground">Consent to be contacted given {formatDateTime(e.consentAt)}.</p>
            {saveError && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{saveError}</AlertDescription>
              </Alert>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground">Mark as:</span>
              {(Object.keys(STATUS) as EnquiryStatusValue[]).map((s) => (
                <Button key={s} size="sm" variant={e.status === s ? "default" : "outline"} disabled={saving !== null || e.status === s} onClick={() => setStatus(s)} aria-pressed={e.status === s}>
                  {saving === s && <Loader2 className="animate-spin" />}
                  {STATUS[s].label}
                </Button>
              ))}
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
