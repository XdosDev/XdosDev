import { siteConfig } from "@shared/site-config";
import { Link } from "@/lib/router";
import { ServicesList } from "@/components/ServicesList";
import { ContactSection } from "@/components/ContactSection";

export function HomePage() {
  return (
    <div className="space-y-10">
      <section className="grid items-center gap-6 md:grid-cols-2">
        <div>
          <p className="text-sm font-medium text-muted-foreground">
            {siteConfig.kind} · {siteConfig.city}
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">{siteConfig.businessName}</h1>
          <p className="mt-2 text-muted-foreground">{siteConfig.tagline}</p>
          <Link href="/book" className="mt-5 inline-flex h-11 items-center rounded-lg bg-brand px-5 text-sm font-medium text-brand-foreground">
            {siteConfig.enquiryLabel}
          </Link>
        </div>
        {siteConfig.heroImageUrl && (
          <img src={siteConfig.heroImageUrl} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
        )}
      </section>
      <section aria-labelledby="services-heading">
        <h2 id="services-heading" className="mb-4 text-xl font-semibold">
          What we offer
        </h2>
        <ServicesList />
      </section>
      <section aria-label="Opening hours and contact">
        <ContactSection />
      </section>
    </div>
  );
}
