import { useMemo, useState } from "react";
import type { EnquiryReceipt } from "@shared/api-types";
import type { Enquiry } from "@shared/enquiry";
import { siteConfig } from "@shared/site-config";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EnquiryForm } from "@/components/EnquiryForm";
import { enquiryWhatsappText } from "@/lib/enquiry-whatsapp";
import { Link } from "@/lib/router";
import { useServices } from "@/lib/use-services";
import { whatsappLink } from "@/lib/utils";

/** All services for the form's dropdown (the API's largest page). */
const SERVICES_IN_FORM = 60;

export function BookPage() {
  const { services, error, loading, retry } = useServices(1, SERVICES_IN_FORM);
  const [sent, setSent] = useState<{ receipt: EnquiryReceipt; enquiry: Enquiry } | null>(null);
  const requestedSlug = useMemo(() => new URLSearchParams(window.location.search).get("service"), []);

  if (sent) {
    return (
      <section className="mx-auto max-w-xl rounded-lg border p-6 text-center sm:p-8" aria-live="polite">
        <h1 className="text-2xl font-semibold tracking-tight">Thank you, we've got your request</h1>
        <p className="mt-2 text-muted-foreground">
          Your reference is <strong className="text-foreground">{sent.receipt.reference}</strong>. {siteConfig.businessName} will contact you on the phone
          number you gave.
        </p>
        {siteConfig.whatsappNumber && (
          <a
            href={whatsappLink(siteConfig.whatsappNumber, enquiryWhatsappText(sent.receipt, sent.enquiry))}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex h-11 items-center rounded-lg bg-brand px-5 font-medium text-brand-foreground"
          >
            Also send it on WhatsApp
          </a>
        )}
        <div className="mt-4">
          <Link href="/" className="text-sm underline underline-offset-4">
            Back to the home page
          </Link>
        </div>
      </section>
    );
  }

  let body;
  if (loading && !services) {
    body = (
      <div className="space-y-4" aria-busy="true" aria-label="Loading form">
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
        <Skeleton className="h-28" />
      </div>
    );
  } else if (error && !services) {
    body = (
      <div role="alert" className="rounded-lg border p-6 text-center">
        <p className="font-medium">We couldn't load the form.</p>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        <Button variant="outline" className="mt-4" onClick={retry}>
          Try again
        </Button>
      </div>
    );
  } else {
    const list = services ?? [];
    const initial = list.find((s) => s.slug === requestedSlug)?.id ?? null;
    body = <EnquiryForm services={list} initialServiceId={initial} onSent={(receipt, enquiry) => setSent({ receipt, enquiry })} />;
  }

  return (
    <section className="mx-auto max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight">{siteConfig.enquiry.heading}</h1>
      <p className="mt-1 mb-6 text-muted-foreground">Fill in the form and we'll get back to you.</p>
      {body}
    </section>
  );
}
