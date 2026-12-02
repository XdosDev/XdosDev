import { siteConfig } from "@shared/site-config";
import { whatsappLink } from "@/lib/utils";

export function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
        <a href="/" className="flex items-center gap-3">
          {siteConfig.logoUrl && <img src={siteConfig.logoUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />}
          <span className="text-lg font-semibold">{siteConfig.businessName}</span>
        </a>
        {siteConfig.whatsappNumber && (
          <a
            href={whatsappLink(siteConfig.whatsappNumber, `Hello ${siteConfig.businessName}, I'd like to make an enquiry.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-foreground"
          >
            Chat on WhatsApp
          </a>
        )}
      </div>
    </header>
  );
}
