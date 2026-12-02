"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FieldError } from "@/components/ui/field-error";
import { apiFetch, errorMessage, ApiClientError } from "@/lib/client/api";
import { otpRequestSchema, otpVerifySchema } from "@/lib/validation/auth";
import { maskPhone } from "@/lib/phone";

const RESEND_SECONDS = 60;

/** Only allow same-site relative redirects after sign-in. */
function safeNext(next: string | null): string {
  if (next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")) return next;
  return "/projects";
}

export function SignInForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [normalised, setNormalised] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function requestCode(e?: React.FormEvent) {
    e?.preventDefault();
    setFormError(null);
    const parsed = otpRequestSchema.safeParse({ phone });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }
    setFieldError(undefined);
    setSubmitting(true);
    try {
      const { data } = await apiFetch<{ challengeId: string }>("/api/auth/otp/request", { method: "POST", json: { phone } });
      setChallengeId(data.challengeId);
      setNormalised(parsed.data.phone);
      setCode("");
      setStep("code");
      setResendIn(RESEND_SECONDS);
    } catch (err) {
      if (err instanceof ApiClientError && err.fieldErrors.phone) setFieldError(err.fieldErrors.phone);
      else setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = otpVerifySchema.safeParse({ challengeId, code });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }
    setFieldError(undefined);
    setSubmitting(true);
    try {
      await apiFetch("/api/auth/otp/verify", { method: "POST", json: parsed.data });
      router.replace(safeNext(params.get("next")));
      router.refresh();
    } catch (err) {
      setFormError(errorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{step === "phone" ? "Sign in or create an account" : "Enter your code"}</CardTitle>
        <CardDescription>
          {step === "phone"
            ? "We'll send a 6-digit code to your phone. No password needed."
            : `We sent a code to ${maskPhone(normalised)}. It expires in 10 minutes.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {formError && (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
        {step === "phone" ? (
          <form onSubmit={requestCode} noValidate className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="phone">Phone number</Label>
              <Input
                id="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="0803 123 4567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-invalid={Boolean(fieldError)}
                aria-describedby={fieldError ? "phone-error" : undefined}
                disabled={submitting}
              />
              <FieldError id="phone-error" message={fieldError} />
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Sending code…" : "Send code"}
            </Button>
          </form>
        ) : (
          <form onSubmit={verifyCode} noValidate className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="code">6-digit code</Label>
              <Input
                id="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                aria-invalid={Boolean(fieldError)}
                aria-describedby={fieldError ? "code-error" : undefined}
                disabled={submitting}
                autoFocus
              />
              <FieldError id="code-error" message={fieldError} />
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Checking…" : "Sign in"}
            </Button>
            <div className="flex items-center justify-between text-sm">
              <button
                type="button"
                className="text-muted-foreground underline-offset-4 hover:underline"
                onClick={() => {
                  setStep("phone");
                  setFieldError(undefined);
                  setFormError(null);
                }}
                disabled={submitting}
              >
                Change number
              </button>
              <button
                type="button"
                className="text-primary underline-offset-4 hover:underline disabled:text-muted-foreground disabled:no-underline"
                onClick={() => requestCode()}
                disabled={submitting || resendIn > 0}
              >
                {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
              </button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
