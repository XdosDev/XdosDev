import { siteConfig } from "@shared/site-config";
import { Link } from "@/lib/router";

export function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          {siteConfig.logoUrl && <img src={siteConfig.logoUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />}
          <span className="truncate text-lg font-semibold">{siteConfig.businessName}</span>
        </Link>
        <nav aria-label="Main" className="shrink-0">
          <Link href="/book" className="inline-flex h-10 items-center rounded-lg bg-brand px-3 text-sm font-medium text-brand-foreground">
            {siteConfig.enquiryLabel}
          </Link>
        </nav>
      </div>
    </header>
  );
}
