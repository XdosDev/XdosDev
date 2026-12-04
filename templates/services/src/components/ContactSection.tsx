import { siteConfig } from "@shared/site-config";
import { whatsappLink } from "@/lib/utils";

/** Opening hours and the ways to reach the business. */
export function ContactSection() {
  const { openingHours, address, phoneNumber, whatsappNumber, contactEmail, businessName } = siteConfig;
  return (
    <div className="grid gap-6 rounded-lg border p-5 sm:grid-cols-2">
      <div>
        <h2 className="mb-3 text-lg font-semibold">Opening hours</h2>
        {openingHours.length > 0 ? (
          <dl className="space-y-1 text-sm">
            {openingHours.map((h) => (
              <div key={h.days} className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{h.days}</dt>
                <dd>{h.hours}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">Contact us for our opening times.</p>
        )}
      </div>
      <div>
        <h2 className="mb-3 text-lg font-semibold">Find us</h2>
        <div className="space-y-2 text-sm">
          <p>{address ?? siteConfig.city}</p>
          <div className="flex flex-wrap gap-2 pt-1">
            {phoneNumber && (
              <a href={`tel:+${phoneNumber}`} className="inline-flex h-10 items-center rounded-lg border px-3 font-medium">
                Call us
              </a>
            )}
            {whatsappNumber && (
              <a
                href={whatsappLink(whatsappNumber, `Hello ${businessName}, I have an enquiry.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center rounded-lg border px-3 font-medium"
              >
                WhatsApp
              </a>
            )}
            {contactEmail && (
              <a href={`mailto:${contactEmail}`} className="inline-flex h-10 items-center rounded-lg border px-3 font-medium">
                Email
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
