"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Download, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/app/page-header";
import { PaginationBar } from "@/components/app/pagination-bar";
import { EmptyState } from "@/components/app/empty-state";
import { useApp } from "@/components/app/app-context";
import { useApiQuery } from "@/lib/client/use-api-query";
import type { PageMeta } from "@/lib/client/api";
import type { ProjectDTO } from "@/lib/client/types";
import { maskPhone } from "@/lib/phone";
import { StatusBadge, TEMPLATE_LABEL } from "./status-badge";

const PAGE_SIZE = 20;

export function ProjectsList() {
  const { user, sitesDomain } = useApp();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<"mine" | "all">("mine");

  // Debounce the search box so we don't query on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const filters = useMemo(() => {
    const p = new URLSearchParams({ scope });
    if (q) p.set("q", q);
    return p;
  }, [q, scope]);
  const url = `/api/projects?${filters}&page=${page}&pageSize=${PAGE_SIZE}`;
  const { data, meta, loading, error, reload } = useApiQuery<ProjectDTO[], PageMeta>(url);
  const isAdmin = user.role === "ADMIN";
  const showOwner = isAdmin && scope === "all";

  return (
    <div>
      <PageHeader
        title="My projects"
        description="Each project is one website or app for your business."
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={`/api/projects/export?${filters}`} download>
                <Download /> Export CSV
              </a>
            </Button>
            <Button asChild>
              <Link href="/projects/new">
                <Plus /> New project
              </Link>
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search projects"
            placeholder="Search by name or address"
            className="pl-9"
            value={search}
            maxLength={80}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {isAdmin && (
          <NativeSelect
            aria-label="Whose projects"
            className="sm:w-48"
            value={scope}
            onChange={(e) => {
              setScope(e.target.value as "mine" | "all");
              setPage(1);
            }}
          >
            <option value="mine">My projects</option>
            <option value="all">All customers</option>
          </NativeSelect>
        )}
      </div>

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription className="flex items-center justify-between gap-4">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={reload}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        {loading && !data ? (
          <div className="space-y-3 p-4" aria-busy="true" aria-label="Loading projects">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : data && data.length === 0 ? (
          q ? (
            <EmptyState
              title="No projects found"
              description={`Nothing matches "${q}". Try another name or address.`}
              action={
                <Button variant="outline" onClick={() => setSearch("")}>
                  Clear search
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="No projects yet"
              description="Create your first project and describe the website your business needs."
              action={
                <Button asChild>
                  <Link href="/projects/new">
                    <Plus /> Create your first project
                  </Link>
                </Button>
              }
            />
          )
        ) : data ? (
          <div className={loading ? "opacity-60 transition-opacity" : undefined}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Web address</TableHead>
                  <TableHead className="hidden sm:table-cell">Template</TableHead>
                  <TableHead>Status</TableHead>
                  {showOwner && <TableHead className="hidden md:table-cell">Owner</TableHead>}
                  <TableHead className="hidden md:table-cell">Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">
                      <Link href={`/projects/${p.id}`} className="hover:underline">
                        {p.name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {p.slug}.{sitesDomain}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">{TEMPLATE_LABEL[p.template]}</TableCell>
                    <TableCell>
                      <StatusBadge status={p.status} />
                    </TableCell>
                    {showOwner && <TableCell className="hidden md:table-cell">{maskPhone(p.owner.phone)}</TableCell>}
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {new Date(p.createdAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                    </TableCell>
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
