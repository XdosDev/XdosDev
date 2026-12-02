import { siteConfig } from "@shared/site-config";
import { SiteHeader } from "@/components/SiteHeader";
import { Catalogue } from "@/components/Catalogue";

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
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
      </main>
      <footer className="border-t">
        <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted-foreground">
          {siteConfig.businessName} · {siteConfig.city}
        </div>
      </footer>
    </div>
  );
}
