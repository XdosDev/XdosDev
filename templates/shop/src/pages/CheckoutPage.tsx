import { useEffect, useState, type FormEvent } from "react";
import type { CheckoutResult } from "@shared/api-types";
import { customerSchema, type CustomerInput } from "@shared/checkout";
import { siteConfig } from "@shared/site-config";
import { useCart } from "@/lib/cart";
import { useCartQuote } from "@/lib/use-cart-quote";
import { whatsappOrderLink } from "@/lib/whatsapp-order";
import { ApiError, apiGet, apiPost } from "@/lib/api";
import { Link } from "@/lib/router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { OrderTotals } from "@/components/OrderTotals";

type Field = keyof CustomerInput;
const EMPTY: Required<CustomerInput> = { name: "", phone: "", email: "", address: "", note: "" };

const inputClass =
  "w-full rounded-lg border bg-background px-3 py-2.5 text-base focus-visible:outline-2 focus-visible:outline-brand aria-[invalid=true]:border-red-600";

export function CheckoutPage() {
  const { items } = useCart();
  const { quote, error: quoteError, loading: quoteLoading, retry } = useCartQuote();
  const [paymentsEnabled, setPaymentsEnabled] = useState<boolean | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [accepted, setAccepted] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Field | "acceptedPrivacy", string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    apiGet<{ paymentsEnabled: boolean }>("/api/checkout/status", ctrl.signal)
      .then((r) => setPaymentsEnabled(r.data.paymentsEnabled))
      .catch((err: Error) => {
        if (err.name !== "AbortError") setPaymentsEnabled(false);
      });
    return () => ctrl.abort();
  }, []);

  if (items.length === 0) {
    return (
      <div className="rounded-lg border p-10 text-center">
        <h1 className="text-xl font-semibold">Your cart is empty</h1>
        <p className="mt-1 text-sm text-muted-foreground">Add products to your cart before checking out.</p>
        <Link href="/" className="mt-4 inline-flex h-10 items-center rounded-lg bg-brand px-4 text-sm font-medium text-brand-foreground">
          Browse products
        </Link>
      </div>
    );
  }

  if (!quote || paymentsEnabled === null) {
    if (quoteError && !quoteLoading) {
      return (
        <div role="alert" className="rounded-lg border p-6 text-center">
          <p className="font-medium">We couldn't load your order.</p>
          <p className="mt-1 text-sm text-muted-foreground">{quoteError}</p>
          <Button variant="outline" className="mt-4" onClick={retry}>
            Try again
          </Button>
        </div>
      );
    }
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading checkout">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const waLink = whatsappOrderLink(quote);

  if (!paymentsEnabled) {
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-lg border p-6 text-center">
        <h1 className="text-xl font-semibold">Online payment is coming soon</h1>
        <p className="text-sm text-muted-foreground">
          {siteConfig.businessName} hasn't switched on card and bank payments yet.
          {waLink ? " You can still place your order on WhatsApp." : " Please contact the shop to order."}
        </p>
        {waLink && (
          <a href={waLink} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-lg bg-brand px-5 text-sm font-medium text-brand-foreground">
            Order on WhatsApp
          </a>
        )}
      </div>
    );
  }

  const cartBlocked = quote.unavailable.length > 0 || quote.lines.length === 0;

  function update(field: Field, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    const parsed = customerSchema.safeParse({ ...form, note: form.note.trim() === "" ? undefined : form.note });
    const next: typeof errors = {};
    if (!parsed.success) for (const i of parsed.error.issues) next[i.path[0] as Field] ??= i.message;
    if (!accepted) next.acceptedPrivacy = "Please confirm you've read the privacy notice.";
    setErrors(next);
    if (!parsed.success || !accepted) return;

    setSubmitting(true);
    try {
      const { data } = await apiPost<CheckoutResult>("/api/checkout", {
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        customer: parsed.data,
        acceptedPrivacy: true,
      });
      // Paystack's secure payment page; it sends the customer back to /order/<reference>.
      window.location.assign(data.authorizationUrl);
    } catch (err) {
      if (err instanceof ApiError && err.code === "CART_CHANGED") retry();
      setSubmitError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setSubmitting(false);
    }
  }

  const field = (name: Field, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="space-y-1">
      <label htmlFor={`co-${name}`} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={`co-${name}`}
        className={inputClass}
        value={form[name]}
        onChange={(e) => update(name, e.target.value)}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={errors[name] ? `co-${name}-error` : undefined}
        disabled={submitting}
        {...props}
      />
      {errors[name] && (
        <p id={`co-${name}-error`} className="text-sm text-red-700">
          {errors[name]}
        </p>
      )}
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <form onSubmit={submit} noValidate className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">Checkout</h1>
        {submitError && (
          <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {submitError} {cartBlocked && <Link href="/cart" className="underline">Review your cart</Link>}
          </p>
        )}
        {field("name", "Full name", { autoComplete: "name", maxLength: 80 })}
        {field("phone", "Phone number", { autoComplete: "tel", inputMode: "tel", placeholder: "0803 123 4567" })}
        {field("email", "Email (for your receipt)", { autoComplete: "email", inputMode: "email", type: "email", maxLength: 120 })}
        {field("address", "Delivery address", { autoComplete: "street-address", maxLength: 300 })}
        {field("note", "Note for the shop (optional)", { maxLength: 500 })}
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
              and agree that my details are used to deliver this order.
            </span>
          </label>
          {errors.acceptedPrivacy && <p className="text-sm text-red-700">{errors.acceptedPrivacy}</p>}
        </div>
        <Button type="submit" className="h-11 w-full" disabled={submitting || cartBlocked}>
          {submitting ? "Opening Paystack…" : "Pay securely with Paystack"}
        </Button>
        <p className="text-xs text-muted-foreground">Card, bank transfer and USSD payments are handled by Paystack. We never see your card details.</p>
      </form>

      <aside className="h-fit space-y-3 rounded-lg border p-4">
        <h2 className="font-semibold">Your order</h2>
        <ul className="space-y-1 text-sm">
          {quote.lines.map((l) => (
            <li key={l.productId} className="flex justify-between gap-2">
              <span>
                {l.quantity} × {l.name}
              </span>
            </li>
          ))}
        </ul>
        {cartBlocked && (
          <p role="alert" className="text-sm">
            Some items are no longer available. <Link href="/cart" className="underline">Review your cart</Link>
          </p>
        )}
        <OrderTotals subtotalKobo={quote.subtotalKobo} deliveryKobo={quote.deliveryKobo} totalKobo={quote.totalKobo} />
        {waLink && (
          <a href={waLink} target="_blank" rel="noopener noreferrer" className="block text-center text-sm underline">
            Prefer WhatsApp? Order there instead
          </a>
        )}
      </aside>
    </div>
  );
}
