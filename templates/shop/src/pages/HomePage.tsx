import { siteConfig } from "@shared/site-config";
import { Catalogue } from "@/components/Catalogue";

export function HomePage() {
  return (
    <>
      <section className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight">{siteConfig.businessName}</h1>
        <p className="mt-2 text-muted-foreground">{siteConfig.tagline}</p>
      </section>
      <section aria-labelledby="catalogue-heading">
        <h2 id="catalogue-heading" className="mb-4 text-xl font-semibold">
          Our products
        </h2>
        <Catalogue />
      </section>
    </>
  );
}
