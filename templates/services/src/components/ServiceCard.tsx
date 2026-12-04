import type { Service } from "@shared/api-types";
import { formatKobo } from "@/lib/utils";
import { Link } from "@/lib/router";

function duration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function ServiceCard({ service }: { service: Service }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-lg border">
      {service.imageUrl && (
        <div className="aspect-[4/3] bg-muted">
          <img src={service.imageUrl} alt={service.name} loading="lazy" className="h-full w-full object-cover" />
        </div>
      )}
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h3 className="font-medium leading-snug">{service.name}</h3>
        {service.description && <p className="text-sm text-muted-foreground">{service.description}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-sm">
          <span className="font-semibold">{service.priceFromKobo === null ? "Ask for a price" : `From ${formatKobo(service.priceFromKobo)}`}</span>
          {service.durationMinutes !== null && <span className="text-muted-foreground">{duration(service.durationMinutes)}</span>}
        </div>
        <Link
          href={`/book?service=${encodeURIComponent(service.id)}`}
          className="mt-3 inline-flex h-10 items-center justify-center rounded-lg border text-sm font-medium hover:bg-muted"
        >
          Choose this
        </Link>
      </div>
    </article>
  );
}
