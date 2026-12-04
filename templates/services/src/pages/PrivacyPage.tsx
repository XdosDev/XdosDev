import { siteConfig } from "@shared/site-config";
import { whatsappLink } from "@/lib/utils";

/**
 * Privacy notice for visitors, written for the Nigeria Data Protection Act 2023 (NDPA) and the
 * NDPC's guidance, filled from the business details in site.config.json: who we are, what we
 * collect and why, the legal basis, who we share it with, how long we keep it, and the visitor's
 * rights. Clinics get the health-data wording, schools the children's-data wording.
 * The owner should review it with their own details.
 */
export function PrivacyPage() {
  const { businessName, businessType, city, address, contactEmail, whatsappNumber, phoneNumber } = siteConfig;
  const where = address ? `${address}, ${city}` : city;
  const contact = [
    contactEmail ? (
      <a key="email" href={`mailto:${contactEmail}`} className="underline">
        {contactEmail}
      </a>
    ) : null,
    whatsappNumber ? (
      <a key="wa" href={whatsappLink(whatsappNumber, "Hello, I have a question about my personal data.")} className="underline" target="_blank" rel="noopener noreferrer">
        WhatsApp +{whatsappNumber}
      </a>
    ) : null,
    phoneNumber ? <span key="tel">phone {phoneNumber}</span> : null,
  ].filter(Boolean);

  return (
    <article className="mx-auto max-w-2xl space-y-5 text-[15px] leading-relaxed">
      <h1 className="text-2xl font-semibold tracking-tight">Privacy notice</h1>
      <p>
        This notice explains how {businessName}, {where}, Nigeria (“we”) uses your personal data when you visit this website or send
        us a request through it, as required by the Nigeria Data Protection Act 2023.
      </p>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">What we collect</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Your name, phone number and (if you give it) email address.</li>
          <li>What your request is about, your preferred date and time, and anything you write in the message.</li>
          <li>The date and time you sent it, and a scrambled (hashed) form of your internet address, used only to block spam.</li>
        </ul>
        {businessType === "clinic" && (
          <p>
            Please don't include detailed medical information in the form. If you choose to tell us about a health condition, that is
            sensitive personal data: we use it only to arrange your care, with your consent, and keep it confidential.
          </p>
        )}
        {businessType === "school" && (
          <p>
            Requests about a child must be sent by a parent or guardian. Details about the child are used only to answer your enquiry
            and are handled with extra care.
          </p>
        )}
        {businessType === "church" && (
          <p>
            Anything you share about your faith or personal circumstances is sensitive personal data. We use it only to respond to you,
            with your consent, and keep it confidential.
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Why we use it</h2>
        <p>
          To reply to your request{businessType === "clinic" || businessType === "school" ? " and arrange your appointment or visit" : ""}. The legal basis
          is your consent, which you give when you tick the box on the form, and taking steps at your request before any agreement with
          you. You can withdraw your consent at any time by contacting us. We don't use your details for marketing unless you separately
          agree to it, and we never sell them.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Who we share it with</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Our website and hosting providers (Xdosdev and Cloudflare), which store the data on our behalf.</li>
          <li>WhatsApp (Meta), only if you choose to message us there.</li>
          <li>Authorities, only when the law requires it.</li>
        </ul>
        <p>Some of these providers may process data outside Nigeria, with the safeguards the NDPA requires.</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">How long we keep it</h2>
        <p>
          Requests are kept for up to 12 months after we last dealt with them, then deleted, unless they become part of a record the law
          requires us to keep longer{businessType === "clinic" ? " (such as medical records)" : businessType === "school" ? " (such as admission records)" : ""}.
          The scrambled internet address is deleted after 30 days.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Your rights</h2>
        <p>
          You can ask to see the personal data we hold about you, correct it, delete it (where we're not required to keep it), restrict or
          object to how we use it, withdraw your consent, or receive a copy of it. You can also complain to the Nigeria Data Protection
          Commission (ndpc.gov.ng).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Contact us</h2>
        {contact.length > 0 ? (
          <p>
            For any privacy question or request, contact {businessName}:{" "}
            {contact.map((c, i) => (
              <span key={i}>
                {i > 0 && (i === contact.length - 1 ? " or " : ", ")}
                {c}
              </span>
            ))}
            .
          </p>
        ) : (
          <p>
            For any privacy question or request, contact {businessName} at {where}.
          </p>
        )}
      </section>
    </article>
  );
}
