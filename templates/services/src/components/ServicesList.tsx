import { useState } from "react";
import { siteConfig } from "@shared/site-config";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/lib/router";
import { useServices } from "@/lib/use-services";
import { ServiceCard } from "./ServiceCard";

const PAGE_SIZE = 12;

export function ServicesList() {
  const [page, setPage] = useState(1);
  const { services, meta, error, loading, retry } = useServices(page, PAGE_SIZE);

  if (loading && !services) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading services">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-40" />
        ))}
      </div>
    );
  }

  if (error && !services) {
    return (
      <div role="alert" className="rounded-lg border p-6 text-center">
        <p className="font-medium">We couldn't load our services.</p>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        <Button variant="outline" className="mt-4" onClick={retry}>
          Try again
        </Button>
      </div>
    );
  }

  if (!services || services.length === 0) {
    return (
      <div className="rounded-lg border p-10 text-center">
        <p className="font-medium">Our services will be listed here soon</p>
        <p className="mt-1 text-sm text-muted-foreground">You can still send us an enquiry and we'll get back to you.</p>
        <Link href="/book" className="mt-4 inline-flex h-10 items-center rounded-lg bg-brand px-4 text-sm font-medium text-brand-foreground">
          {siteConfig.enquiry.buttonLabel}
        </Link>
      </div>
    );
  }

  return (
    <div className={loading ? "opacity-60 transition-opacity" : undefined}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {services.map((s) => (
          <ServiceCard key={s.id} service={s} />
        ))}
      </div>
      {meta && meta.totalPages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Service pages">
          <Button variant="outline" disabled={loading || page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {meta.page} of {meta.totalPages}
          </span>
          <Button variant="outline" disabled={loading || page >= meta.totalPages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </nav>
      )}
    </div>
  );
}
