import { useMemo, useState, type FormEvent } from "react";
import type { EnquiryReceipt, Service } from "@shared/api-types";
import { enquirySchema, lagosToday, MAX_DAYS_AHEAD, TIME_OF_DAY, TIME_OF_DAY_LABEL, type Enquiry } from "@shared/enquiry";
import { siteConfig } from "@shared/site-config";
import { ApiError, apiPost } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { Link } from "@/lib/router";

type Errors = Partial<Record<string, string>>;

const firstErrors = (fieldErrors: Record<string, string[] | undefined>): Errors =>
  Object.fromEntries(Object.entries(fieldErrors).flatMap(([k, v]) => (v?.[0] ? [[k, v[0]]] : [])));

export function EnquiryForm({
  services,
  initialServiceId,
  onSent,
}: {
  services: Service[];
  initialServiceId: string | null;
  onSent: (receipt: EnquiryReceipt, enquiry: Enquiry) => void;
}) {
  const [values, setValues] = useState({
    name: "",
    phone: "",
    email: "",
    serviceId: initialServiceId ?? "",
    preferredDate: "",
    timeOfDay: "",
    message: "",
    website: "",
  });
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const today = useMemo(() => lagosToday(), []);
  const lastDay = useMemo(() => lagosToday(new Date(Date.now() + MAX_DAYS_AHEAD * 86_400_000)), []);

  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));
  const invalid = (key: string) => ({ "aria-invalid": Boolean(errors[key]), "aria-describedby": errors[key] ? `${key}-error` : undefined });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = enquirySchema.safeParse({
      ...values,
      timeOfDay: values.timeOfDay || null,
      consent,
    });
    if (!parsed.success) {
      setErrors(firstErrors(parsed.error.flatten().fieldErrors as Record<string, string[]>));
      return;
    }
    if (parsed.data.preferredDate && (parsed.data.preferredDate < today || parsed.data.preferredDate > lastDay)) {
      setErrors({ preferredDate: "Choose a date from today onwards." });
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const { data } = await apiPost<EnquiryReceipt>("/api/enquiries", { ...values, timeOfDay: values.timeOfDay || null, consent });
      onSent(data, parsed.data);
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details as { fieldErrors?: Record<string, string[]> } | undefined;
        if (details?.fieldErrors) setErrors(firstErrors(details.fieldErrors));
        setFormError(err.message);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {formError && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {formError}
        </div>
      )}

      <Field id="name" label="Full name" error={errors.name}>
        <input id="name" autoComplete="name" className={inputClass} value={values.name} onChange={set("name")} disabled={submitting} {...invalid("name")} />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="phone" label="Phone number" hint="We'll call or WhatsApp you on this number." error={errors.phone}>
          <input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0803 123 4567" className={inputClass} value={values.phone} onChange={set("phone")} disabled={submitting} {...invalid("phone")} />
        </Field>
        <Field id="email" label={<>Email <span className="font-normal text-muted-foreground">(optional)</span></>} error={errors.email}>
          <input id="email" type="email" autoComplete="email" className={inputClass} value={values.email} onChange={set("email")} disabled={submitting} {...invalid("email")} />
        </Field>
      </div>

      {services.length > 0 && (
        <Field id="serviceId" label="What is it about?" error={errors.serviceId}>
          <select id="serviceId" className={inputClass} value={values.serviceId} onChange={set("serviceId")} disabled={submitting} {...invalid("serviceId")}>
            <option value="">General enquiry</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
      )}

      {siteConfig.enquiry.askPreferredDate && (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="preferredDate" label={<>Preferred date <span className="font-normal text-muted-foreground">(optional)</span></>} error={errors.preferredDate}>
            <input id="preferredDate" type="date" min={today} max={lastDay} className={inputClass} value={values.preferredDate} onChange={set("preferredDate")} disabled={submitting} {...invalid("preferredDate")} />
          </Field>
          <Field id="timeOfDay" label={<>Preferred time <span className="font-normal text-muted-foreground">(optional)</span></>} error={errors.timeOfDay}>
            <select id="timeOfDay" className={inputClass} value={values.timeOfDay} onChange={set("timeOfDay")} disabled={submitting} {...invalid("timeOfDay")}>
              <option value="">Any time</option>
              {TIME_OF_DAY.map((t) => (
                <option key={t} value={t}>
                  {TIME_OF_DAY_LABEL[t]}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}

      <Field id="message" label={<>Message <span className="font-normal text-muted-foreground">(optional)</span></>} error={errors.message}>
        <textarea id="message" rows={4} maxLength={1000} className={`${inputClass} h-auto py-2`} value={values.message} onChange={set("message")} disabled={submitting} {...invalid("message")} />
      </Field>

      {/* Honeypot for spam bots: hidden from people and screen readers. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label htmlFor="website">Leave this empty</label>
        <input id="website" tabIndex={-1} autoComplete="off" value={values.website} onChange={set("website")} />
      </div>

      <div className="space-y-1.5">
        <label className="flex items-start gap-3 text-sm leading-relaxed">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            disabled={submitting}
            className="mt-1 size-5 shrink-0 accent-[var(--brand)]"
            aria-invalid={Boolean(errors.consent)}
            aria-describedby={errors.consent ? "consent-error" : undefined}
          />
          <span>
            I agree that {siteConfig.businessName} may use these details to reply to my request, as explained in the{" "}
            <Link href="/privacy" className="underline underline-offset-4">
              privacy notice
            </Link>
            .
          </span>
        </label>
        {errors.consent && (
          <p id="consent-error" className="text-sm text-red-700">
            {errors.consent}
          </p>
        )}
      </div>

      <Button type="submit" className="h-11 w-full sm:w-auto" disabled={submitting}>
        {submitting ? "Sending…" : "Send request"}
      </Button>
    </form>
  );
}
