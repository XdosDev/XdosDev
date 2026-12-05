"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { createContext, useContext, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/app/empty-state";
import { useApp } from "@/components/app/app-context";
import { useApiQuery } from "@/lib/client/use-api-query";
import type { ProjectDTO } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { StatusBadge, TEMPLATE_LABEL } from "./status-badge";

type ProjectCtx = { project: ProjectDTO; setProject: (p: ProjectDTO) => void };
const Ctx = createContext<ProjectCtx | null>(null);

export function useProject(): ProjectCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useProject must be used inside ProjectShell");
  return v;
}

/** Loads the project once for all its tabs (Build, History, Photos, Payments, Settings) and shows the shared header. */
export function ProjectShell({ children }: { children: React.ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, reload } = useApiQuery<ProjectDTO>(`/api/projects/${encodeURIComponent(id)}`);

  if (loading && !data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading project">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-[60vh] w-full" />
      </div>
    );
  }

  if (!data) {
    return (
      <Card className="max-w-3xl">
        <EmptyState
          title={error ? "Couldn't load this project" : "Project not found"}
          description={error ?? "It may have been deleted, or it belongs to another account."}
          action={
            <div className="flex gap-2">
              {error && (
                <Button variant="outline" onClick={reload}>
                  Retry
                </Button>
              )}
              <Button asChild>
                <Link href="/projects">Back to my projects</Link>
              </Button>
            </div>
          }
        />
      </Card>
    );
  }

  return <LoadedShell key={data.id} initial={data}>{children}</LoadedShell>;
}

function LoadedShell({ initial, children }: { initial: ProjectDTO; children: React.ReactNode }) {
  const [project, setProject] = useState(initial);
  const { sitesDomain } = useApp();
  const pathname = usePathname();
  const base = `/projects/${project.id}`;
  const tabs = [
    { href: base, label: "Build" },
    { href: `${base}/history`, label: "History" },
    { href: `${base}/photos`, label: "Photos" },
    // Online payment is part of the shop template only.
    // Customers: orders for shops, enquiries for services sites.
    project.template === "SHOP" ? { href: `${base}/orders`, label: "Orders" } : { href: `${base}/enquiries`, label: "Enquiries" },
    ...(project.template === "SHOP" ? [{ href: `${base}/payments`, label: "Payments" }] : []),
    { href: `${base}/publish`, label: "Publish" },
    { href: `${base}/settings`, label: "Settings" },
  ];

  return (
    <Ctx.Provider value={{ project, setProject }}>
      <div className="space-y-4">
        <div>
          <Button variant="ghost" size="sm" asChild className="mb-1 -ml-2">
            <Link href="/projects">
              <ArrowLeft /> My projects
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
            <StatusBadge status={project.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {TEMPLATE_LABEL[project.template]} · {project.slug}.{sitesDomain}
          </p>
        </div>
        <nav aria-label="Project" className="flex gap-1 border-b">
          {tabs.map((t) => {
            const active = pathname === t.href;
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px border-b-2 px-3 py-2 text-sm transition-colors",
                  active ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
        {children}
      </div>
    </Ctx.Provider>
  );
}
