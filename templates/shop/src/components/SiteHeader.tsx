import { siteConfig } from "@shared/site-config";
import { whatsappLink } from "@/lib/utils";
import { Link } from "@/lib/router";
import { useCart } from "@/lib/cart";

export function SiteHeader() {
  const { count } = useCart();
  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          {siteConfig.logoUrl && <img src={siteConfig.logoUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />}
          <span className="truncate text-lg font-semibold">{siteConfig.businessName}</span>
        </Link>
        <nav aria-label="Main" className="flex shrink-0 items-center gap-2">
          {siteConfig.whatsappNumber && (
            <a
              href={whatsappLink(siteConfig.whatsappNumber, `Hello ${siteConfig.businessName}, I'd like to make an enquiry.`)}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden rounded-lg border px-3 py-2 text-sm font-medium sm:inline-flex"
            >
              Chat on WhatsApp
            </a>
          )}
          <Link href="/cart" className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-3 text-sm font-medium text-brand-foreground">
            Cart
            <span className="rounded-full bg-brand-foreground px-2 text-xs text-brand" aria-label={`${count} items in cart`}>
              {count}
            </span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
