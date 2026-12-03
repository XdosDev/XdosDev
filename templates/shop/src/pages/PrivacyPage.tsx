import { siteConfig } from "@shared/site-config";
import { whatsappLink } from "@/lib/utils";

/**
 * Privacy notice for customers, written for the Nigeria Data Protection Act 2023 (NDPA) and
 * the NDPC's guidance: who we are, what we collect and why, who we share it with, how long
 * we keep it, and the customer's rights. The owner should review it with their own details.
 */
export function PrivacyPage() {
  const contact = [
    siteConfig.contactEmail ? (
      <a key="email" href={`mailto:${siteConfig.contactEmail}`} className="underline">
        {siteConfig.contactEmail}
      </a>
    ) : null,
    siteConfig.whatsappNumber ? (
      <a key="wa" href={whatsappLink(siteConfig.whatsappNumber, "Hello, I have a question about my personal data.")} className="underline" target="_blank" rel="noopener noreferrer">
        WhatsApp +{siteConfig.whatsappNumber}
      </a>
    ) : null,
  ].filter(Boolean);

  return (
    <article className="mx-auto max-w-2xl space-y-5 text-[15px] leading-relaxed">
      <h1 className="text-2xl font-semibold tracking-tight">Privacy notice</h1>
      <p>
        This notice explains how {siteConfig.businessName}, {siteConfig.city}, Nigeria (“we”) uses your personal data when you
        shop on this website, as required by the Nigeria Data Protection Act 2023.
      </p>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">What we collect</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Your name, phone number, email address and delivery address, when you place an order.</li>
          <li>What you ordered, the amount and the payment status.</li>
          <li>Your cart, stored only in your own browser until you order.</li>
        </ul>
        <p>We do not receive or store your card or bank details. Payments are handled by Paystack.</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Why we use it</h2>
        <p>
          To process, deliver and support your order, and to send your receipt. The legal basis is the performance of our contract
          with you. We don't use your details for marketing unless you separately agree to it, and we never sell them.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Who we share it with</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Paystack Payments Limited, to take your payment (your email and the order amount).</li>
          <li>Our website and hosting providers (Xdosdev and Cloudflare), which store the data on our behalf.</li>
          <li>Delivery riders or couriers, who receive only your name, phone number and address.</li>
          <li>Authorities, only when the law requires it.</li>
        </ul>
        <p>Some of these providers may process data outside Nigeria, with the safeguards the NDPA requires.</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">How long we keep it</h2>
        <p>Order records are kept for six years to meet tax and accounting rules, then deleted. Your browser cart is removed when you order or clear your browser data.</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Your rights</h2>
        <p>
          You can ask to see the personal data we hold about you, correct it, delete it (where we're not required to keep it), restrict or
          object to how we use it, or receive a copy of it. You can also complain to the Nigeria Data Protection Commission (ndpc.gov.ng).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Contact us</h2>
        {contact.length > 0 ? (
          <p>
            For any privacy question or request, contact {siteConfig.businessName}:{" "}
            {contact.map((c, i) => (
              <span key={i}>
                {i > 0 && " or "}
                {c}
              </span>
            ))}
            .
          </p>
        ) : (
          <p>For any privacy question or request, contact {siteConfig.businessName} in {siteConfig.city}.</p>
        )}
      </section>
    </article>
  );
}
