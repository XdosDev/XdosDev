import { siteConfig } from "@shared/site-config";
import { Link } from "@/lib/router";

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-muted-foreground">
        <span>
          {siteConfig.businessName} · {siteConfig.address ? `${siteConfig.address}, ${siteConfig.city}` : siteConfig.city}
        </span>
        <Link href="/privacy" className="underline underline-offset-4">
          Privacy notice
        </Link>
      </div>
    </footer>
  );
}
