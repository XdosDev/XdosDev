import { useState, type FormEvent } from "react";
import type { EnquiryResult } from "@shared/api-types";
import { enquirySchema } from "@shared/enquiry";
import { siteConfig } from "@shared/site-config";
import { ApiError, apiPost } from "@/lib/api";
import { useServices } from "@/lib/use-services";
import { Link } from "@/lib/router";
import { whatsappLink } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

type Field = "name" | "phone" | "email" | "serviceId" | "preferredDate" | "message" | "acceptedPrivacy";

const inputClass =
  "w-full rounded-lg border bg-background px-3 py-2.5 text-base focus-visible:outline-2 focus-visible:outline-brand aria-[invalid=true]:border-red-600";

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function BookPage() {
  // Services shown in the dropdown (the first 60 is plenty for a small business).
  const { services, loading: servicesLoading, error: servicesError } = useServices(1, 60);
  const [form, setForm] = useState(() => ({
    name: "",
    phone: "",
    email: "",
    serviceId: new URLSearchParams(window.location.search).get("service") ?? "",
    preferredDate: "",
    message: "",
    website: "",
  }));
  const [accepted, setAccepted] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<EnquiryResult | null>(null);

  function update(field: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    const parsed = enquirySchema.safeParse({ ...form, serviceId: form.serviceId || undefined, acceptedPrivacy: accepted || undefined });
    if (!parsed.success) {
      const next: typeof errors = {};
      for (const i of parsed.error.issues) next[i.path[0] as Field] ??= i.message;
      setErrors(next);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const { data } = await apiPost<EnquiryResult>("/api/enquiries", parsed.data);
      setDone(data);
      window.scrollTo(0, 0);
    } catch (err) {
      const details = err instanceof ApiError ? (err.details as { fieldErrors?: Record<string, string[]> } | undefined) : undefined;
      if (details?.fieldErrors) {
        const next: typeof errors = {};
        for (const [k, v] of Object.entries(details.fieldErrors)) next[k as Field] = v[0];
        setErrors(next);
      }
      setSubmitError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    const chosen = services?.find((s) => s.id === form.serviceId);
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-lg border p-6 text-center" role="status">
        <h1 className="text-xl font-semibold">Thank you, we've received your message</h1>
        <p className="text-sm text-muted-foreground">
          {siteConfig.businessName} will contact you on {form.phone} soon{chosen ? ` about ${chosen.name}` : ""}.
        </p>
        <p className="text-sm">
          Your reference: <strong>{done.reference}</strong>
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {siteConfig.whatsappNumber && (
            <a
              href={whatsappLink(siteConfig.whatsappNumber, `Hello ${siteConfig.businessName}, I just sent a request (${done.reference}).`)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center rounded-lg border px-4 text-sm font-medium"
            >
              Follow up on WhatsApp
            </a>
          )}
          <Link href="/" className="inline-flex h-10 items-center rounded-lg bg-brand px-4 text-sm font-medium text-brand-foreground">
            Back to the home page
          </Link>
        </div>
      </div>
    );
  }

  const fieldProps = (name: Exclude<Field, "acceptedPrivacy">) => ({
    id: `bk-${name}`,
    value: form[name],
    "aria-invalid": Boolean(errors[name]),
    "aria-describedby": errors[name] ? `bk-${name}-error` : undefined,
    disabled: submitting,
    className: inputClass,
  });
  const errorFor = (name: Field) =>
    errors[name] ? (
      <p id={`bk-${name}-error`} className="text-sm text-red-700">
        {errors[name]}
      </p>
    ) : null;

  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-lg space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">{siteConfig.enquiryLabel}</h1>
      <p className="text-sm text-muted-foreground">Fill this in and we'll get back to you by phone or WhatsApp.</p>
      {submitError && (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {submitError}
        </p>
      )}

      <div className="space-y-1">
        <label htmlFor="bk-name" className="text-sm font-medium">Your name</label>
        <input {...fieldProps("name")} autoComplete="name" maxLength={80} onChange={(e) => update("name", e.target.value)} />
        {errorFor("name")}
      </div>
      <div className="space-y-1">
        <label htmlFor="bk-phone" className="text-sm font-medium">Phone number</label>
        <input {...fieldProps("phone")} autoComplete="tel" inputMode="tel" placeholder="0803 123 4567" onChange={(e) => update("phone", e.target.value)} />
        {errorFor("phone")}
      </div>
      <div className="space-y-1">
        <label htmlFor="bk-email" className="text-sm font-medium">Email (optional)</label>
        <input {...fieldProps("email")} type="email" autoComplete="email" inputMode="email" maxLength={120} onChange={(e) => update("email", e.target.value)} />
        {errorFor("email")}
      </div>
      <div className="space-y-1">
        <label htmlFor="bk-serviceId" className="text-sm font-medium">Service (optional)</label>
        {servicesLoading && !services ? (
          <Skeleton className="h-11" />
        ) : (
          <select {...fieldProps("serviceId")} onChange={(e) => update("serviceId", e.target.value)}>
            <option value="">{servicesError ? "Couldn't load services — describe it below" : "Not sure / something else"}</option>
            {services?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}
        {errorFor("serviceId")}
      </div>
      <div className="space-y-1">
        <label htmlFor="bk-preferredDate" className="text-sm font-medium">Preferred date (optional)</label>
        <input {...fieldProps("preferredDate")} type="date" min={localToday()} onChange={(e) => update("preferredDate", e.target.value)} />
        {errorFor("preferredDate")}
      </div>
      <div className="space-y-1">
        <label htmlFor="bk-message" className="text-sm font-medium">How can we help?</label>
        <textarea
          id="bk-message"
          rows={4}
          value={form.message}
          maxLength={1000}
          onChange={(e) => update("message", e.target.value)}
          aria-invalid={Boolean(errors.message)}
          aria-describedby={errors.message ? "bk-message-error" : undefined}
          disabled={submitting}
          className={inputClass}
        />
        {errorFor("message")}
      </div>
      {/* Honeypot: hidden from people and screen readers; bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="bk-website">Website</label>
        <input id="bk-website" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => update("website", e.target.value)} />
      </div>
      <div className="space-y-1">
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1 h-5 w-5"
            checked={accepted}
            onChange={(e) => {
              setAccepted(e.target.checked);
              setErrors((x) => ({ ...x, acceptedPrivacy: undefined }));
            }}
            disabled={submitting}
            aria-invalid={Boolean(errors.acceptedPrivacy)}
          />
          <span>
            I've read the{" "}
            <Link href="/privacy" className="underline" target="_blank">
              privacy notice
            </Link>{" "}
            and agree that my details are used to answer this request.
          </span>
        </label>
        {errorFor("acceptedPrivacy")}
      </div>
      <Button type="submit" className="h-11 w-full" disabled={submitting}>
        {submitting ? "Sending…" : "Send"}
      </Button>
    </form>
  );
}
