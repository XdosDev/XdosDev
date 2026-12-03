import { siteConfig, telHref } from "@shared/site-config";
import { whatsappLink } from "@/lib/utils";

/** Address, phone, WhatsApp, email and opening hours from site.config.json. */
export function ContactDetails() {
  const { address, city, phoneNumber, whatsappNumber, contactEmail, openingHours } = siteConfig;
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <div className="space-y-2 text-[15px]">
        <h3 className="font-semibold">Find us</h3>
        <p>{address ? `${address}, ${city}` : city}</p>
        {phoneNumber && (
          <p>
            Call:{" "}
            <a href={telHref(phoneNumber)} className="underline underline-offset-4">
              {phoneNumber}
            </a>
          </p>
        )}
        {whatsappNumber && (
          <p>
            WhatsApp:{" "}
            <a
              href={whatsappLink(whatsappNumber, `Hello ${siteConfig.businessName}, I'd like to make an enquiry.`)}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4"
            >
              +{whatsappNumber}
            </a>
          </p>
        )}
        {contactEmail && (
          <p>
            Email:{" "}
            <a href={`mailto:${contactEmail}`} className="underline underline-offset-4">
              {contactEmail}
            </a>
          </p>
        )}
      </div>
      <div className="space-y-2 text-[15px]">
        <h3 className="font-semibold">Opening hours</h3>
        {openingHours.length > 0 ? (
          <dl className="space-y-1">
            {openingHours.map((h) => (
              <div key={h.days} className="flex justify-between gap-4 border-b pb-1 last:border-0">
                <dt>{h.days}</dt>
                <dd className="text-muted-foreground">{h.hours}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-muted-foreground">Contact us for our opening hours.</p>
        )}
      </div>
    </div>
  );
}
