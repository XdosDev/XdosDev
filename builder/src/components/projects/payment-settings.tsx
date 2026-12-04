"use client";

import { useState } from "react";
import { KeyRound, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FieldError } from "@/components/ui/field-error";
import { EmptyState } from "@/components/app/empty-state";
import { apiFetch, ApiClientError, errorMessage } from "@/lib/client/api";
import { useApiQuery } from "@/lib/client/use-api-query";
import type { PaymentSettingsDTO } from "@/lib/client/types";
import { paystackKeysSchema } from "@/lib/validation/payments";
import { useProject } from "./project-shell";

type Field = "publicKey" | "secretKey";

/** Payments tab: the owner connects their own Paystack account so customers pay them directly. */
export function PaymentSettings() {
  const { project } = useProject();
  if (project.template !== "SHOP") {
    return (
      <Card className="max-w-3xl">
        <EmptyState
          title="Online payment is for shops"
          description="Services sites take bookings and enquiries; customers pay you directly. Online payment is available for online shop projects."
          action={
            <Button asChild variant="outline">
              <a href={`/projects/${project.id}`}>Back to your site</a>
            </Button>
          }
        />
      </Card>
    );
  }
  return <ShopPaymentSettings projectId={project.id} />;
}

function ShopPaymentSettings({ projectId }: { projectId: string }) {
  const url = `/api/projects/${projectId}/payments`;
  const { data, loading, error, reload } = useApiQuery<PaymentSettingsDTO>(url);
  const [override, setOverride] = useState<PaymentSettingsDTO | null>(null);
  const state = override ?? data;

  if (loading && !state) {
    return (
      <div className="max-w-3xl space-y-4" aria-busy="true" aria-label="Loading payment settings">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (!state) {
    return (
      <Card className="max-w-3xl">
        <EmptyState title="Couldn't load payment settings" description={error ?? "Please try again."} action={<Button onClick={reload}>Retry</Button>} />
      </Card>
    );
  }
  return <PaymentSettingsView url={url} state={state} onChange={setOverride} />;
}

function PaymentSettingsView({ url, state, onChange }: { url: string; state: PaymentSettingsDTO; onChange: (s: PaymentSettingsDTO) => void }) {
  const [publicKey, setPublicKey] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [removing, setRemoving] = useState(false);
  const s = state.settings;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaved(false);
    const parsed = paystackKeysSchema.safeParse({ publicKey, secretKey });
    if (!parsed.success) {
      const fe: typeof errors = {};
      for (const i of parsed.error.issues) fe[i.path[0] as Field] ??= i.message;
      setErrors(fe);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const { data } = await apiFetch<PaymentSettingsDTO>(url, { method: "PUT", json: parsed.data });
      onChange(data);
      setPublicKey("");
      setSecretKey("");
      setSaved(true);
    } catch (err) {
      if (err instanceof ApiClientError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setRemoving(true);
    setFormError(null);
    setSaved(false);
    try {
      const { data } = await apiFetch<PaymentSettingsDTO>(url, { method: "DELETE" });
      onChange(data);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Paystack {s ? <Badge variant="success">Connected · {s.mode === "TEST" ? "test mode" : "live"}</Badge> : <Badge variant="secondary">Not connected</Badge>}
          </CardTitle>
          <CardDescription>
            Customers pay with card, bank transfer or USSD through your own Paystack account, and the money goes to you. Until you connect it,
            your shop takes orders on WhatsApp.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {s ? (
            <dl className="grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">Public key</dt>
                <dd className="break-all font-mono text-xs">{s.publicKey}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Secret key</dt>
                <dd className="font-mono text-xs">sk_{s.mode === "TEST" ? "test" : "live"}_…{s.secretKeyLast4}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Last changed</dt>
                <dd>{new Date(s.updatedAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">No keys saved yet.</p>
          )}
          <p className="mt-4 text-xs text-muted-foreground">
            Your secret key is encrypted and never shown again, never put in your site&apos;s code and never shared with the AI. Payments switch on
            when your site is published.
          </p>
        </CardContent>
      </Card>

      {state.canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle>{s ? "Replace keys" : "Connect Paystack"}</CardTitle>
            <CardDescription>
              In Paystack, open Settings → API Keys &amp; Webhooks and copy your <strong>test</strong> keys. Live keys can&apos;t be used yet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!state.canSave && (
              <Alert variant="destructive" className="mb-4">
                <AlertDescription>Saving payment keys isn&apos;t set up on Xdosdev yet. Please contact support.</AlertDescription>
              </Alert>
            )}
            {formError && (
              <Alert variant="destructive" className="mb-4">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}
            <form onSubmit={save} noValidate className="space-y-4" autoComplete="off">
              <div className="space-y-2">
                <Label htmlFor="pk">Public key</Label>
                <Input
                  id="pk"
                  value={publicKey}
                  placeholder="pk_test_…"
                  spellCheck={false}
                  onChange={(e) => {
                    setPublicKey(e.target.value);
                    setErrors((x) => ({ ...x, publicKey: undefined }));
                  }}
                  aria-invalid={Boolean(errors.publicKey)}
                  aria-describedby={errors.publicKey ? "pk-error" : undefined}
                  disabled={saving || !state.canSave}
                />
                <FieldError id="pk-error" message={errors.publicKey} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sk">Secret key</Label>
                <Input
                  id="sk"
                  type="password"
                  autoComplete="new-password"
                  value={secretKey}
                  placeholder="sk_test_…"
                  spellCheck={false}
                  onChange={(e) => {
                    setSecretKey(e.target.value);
                    setErrors((x) => ({ ...x, secretKey: undefined }));
                  }}
                  aria-invalid={Boolean(errors.secretKey)}
                  aria-describedby={errors.secretKey ? "sk-error" : undefined}
                  disabled={saving || !state.canSave}
                />
                <FieldError id="sk-error" message={errors.secretKey} />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={saving || !state.canSave || !publicKey || !secretKey}>
                  <KeyRound /> {saving ? "Checking with Paystack…" : s ? "Replace keys" : "Save keys"}
                </Button>
                {s && (
                  <Button type="button" variant="outline" onClick={remove} disabled={removing || saving}>
                    <Trash2 /> {removing ? "Removing…" : "Disconnect Paystack"}
                  </Button>
                )}
                {saved && (
                  <span className="text-sm text-success" role="status">
                    Paystack connected.
                  </span>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <Alert>
          <AlertDescription>Only the business owner can change payment keys.</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
