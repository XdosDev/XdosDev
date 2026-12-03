import type { CartQuote } from "@shared/api-types";
import { siteConfig } from "@shared/site-config";
import { formatKobo, whatsappLink } from "./utils";

/** A ready-to-send WhatsApp order message built from the server-priced cart. */
export function whatsappOrderLink(quote: CartQuote): string | null {
  if (!siteConfig.whatsappNumber || quote.lines.length === 0) return null;
  const lines = quote.lines.map((l) => `• ${l.quantity} × ${l.name} — ${formatKobo(l.lineTotalKobo)}`);
  const text = [
    `Hello ${siteConfig.businessName}, I'd like to order:`,
    ...lines,
    quote.deliveryKobo > 0 ? `Delivery: ${formatKobo(quote.deliveryKobo)}` : null,
    `Total: ${formatKobo(quote.totalKobo)}`,
    "",
    "My name:",
    "Delivery address:",
  ]
    .filter((l): l is string => l !== null)
    .join("\n");
  return whatsappLink(siteConfig.whatsappNumber, text);
}
