import type { Service } from "@shared/api-types";
import { siteConfig } from "@shared/site-config";
import { Link } from "@/lib/router";
import { formatDuration, formatKobo } from "@/lib/utils";

export function ServiceCard({ service }: { service: Service }) {
  const facts = [
    service.durationMinutes ? formatDuration(service.durationMinutes) : null,
    service.priceFromKobo !== null ? `From ${formatKobo(service.priceFromKobo)}` : null,
  ].filter(Boolean);
  return (
    <article className="flex flex-col rounded-lg border p-4">
      {service.imageUrl && (
        <img src={service.imageUrl} alt={service.name} loading="lazy" className="-mx-4 -mt-4 mb-3 aspect-[4/3] w-[calc(100%+2rem)] max-w-none rounded-t-lg object-cover" />
      )}
      <h3 className="font-semibold">{service.name}</h3>
      {facts.length > 0 && <p className="mt-1 text-sm text-muted-foreground">{facts.join(" · ")}</p>}
      {service.description && <p className="mt-2 flex-1 text-sm leading-relaxed">{service.description}</p>}
      <Link
        href={`/book?service=${encodeURIComponent(service.slug)}`}
        className="mt-4 inline-flex h-10 items-center justify-center rounded-lg border px-4 text-sm font-medium hover:bg-muted"
        aria-label={`${siteConfig.enquiry.buttonLabel}: ${service.name}`}
      >
        {siteConfig.enquiry.buttonLabel}
      </Link>
    </article>
  );
}
