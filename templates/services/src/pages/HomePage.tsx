import { siteConfig } from "@shared/site-config";
import { ContactDetails } from "@/components/ContactDetails";
import { ServicesList } from "@/components/ServicesList";
import { Link } from "@/lib/router";

export function HomePage() {
  return (
    <div className="space-y-12">
      <section className="rounded-lg bg-muted px-6 py-10 sm:px-10">
        <h1 className="text-3xl font-semibold tracking-tight">{siteConfig.businessName}</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">{siteConfig.tagline}</p>
        <Link href="/book" className="mt-6 inline-flex h-11 items-center rounded-lg bg-brand px-5 font-medium text-brand-foreground">
          {siteConfig.enquiry.heading}
        </Link>
      </section>

      <section aria-labelledby="services-heading">
        <h2 id="services-heading" className="mb-4 text-xl font-semibold">
          What we offer
        </h2>
        <ServicesList />
      </section>

      <section aria-labelledby="about-heading" className="max-w-3xl">
        <h2 id="about-heading" className="mb-2 text-xl font-semibold">
          About us
        </h2>
        <p className="whitespace-pre-line leading-relaxed">{siteConfig.about}</p>
      </section>

      <section aria-labelledby="contact-heading">
        <h2 id="contact-heading" className="mb-4 text-xl font-semibold">
          Contact us
        </h2>
        <ContactDetails />
      </section>
    </div>
  );
}
