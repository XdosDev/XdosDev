"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FieldError } from "@/components/ui/field-error";
import { PageHeader } from "@/components/app/page-header";
import { useApp } from "@/components/app/app-context";
import { apiFetch, ApiClientError, errorMessage } from "@/lib/client/api";
import type { ProjectDTO } from "@/lib/client/types";
import { TEMPLATES, createProjectSchema, suggestSlug } from "@/lib/validation/project";
import { cn } from "@/lib/utils";

type Errors = Partial<Record<"name" | "slug" | "template" | "description", string>>;

export function NewProjectForm() {
  const router = useRouter();
  const { sitesDomain } = useApp();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [template, setTemplate] = useState<"SHOP" | "SERVICES" | "">("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const input = { name, slug, template: template || undefined, description: description.trim() || undefined };
    const parsed = createProjectSchema.safeParse(input);
    if (!parsed.success) {
      const fe: Errors = {};
      for (const issue of parsed.error.issues) {
        const k = issue.path[0] as keyof Errors;
        fe[k] ??= issue.message;
      }
      setErrors(fe);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const { data } = await apiFetch<ProjectDTO>("/api/projects", { method: "POST", json: parsed.data });
      router.push(`/projects/${data.id}`);
    } catch (err) {
      if (err instanceof ApiClientError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors as Errors);
      else setFormError(errorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-2xl">
      <Button variant="ghost" size="sm" asChild className="mb-2 -ml-2">
        <Link href="/projects">
          <ArrowLeft /> My projects
        </Link>
      </Button>
      <PageHeader title="New project" description="Start with the basics. You'll describe the rest to the AI in the next step." />
      <Card>
        <CardContent className="pt-6">
          {formError && (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          <form onSubmit={onSubmit} noValidate className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="name">Business name</Label>
              <Input
                id="name"
                placeholder="Mama Ada's Kitchen"
                value={name}
                maxLength={80}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slugEdited) setSlug(suggestSlug(e.target.value));
                }}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "name-error" : undefined}
                disabled={submitting}
              />
              <FieldError id="name-error" message={errors.name} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="slug">Web address</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="slug"
                  placeholder="mama-adas-kitchen"
                  value={slug}
                  maxLength={40}
                  onChange={(e) => {
                    setSlugEdited(true);
                    setSlug(e.target.value.toLowerCase());
                  }}
                  aria-invalid={Boolean(errors.slug)}
                  aria-describedby={errors.slug ? "slug-error" : "slug-hint"}
                  disabled={submitting}
                />
                <span className="shrink-0 text-sm text-muted-foreground">.{sitesDomain}</span>
              </div>
              {errors.slug ? (
                <FieldError id="slug-error" message={errors.slug} />
              ) : (
                <p id="slug-hint" className="text-sm text-muted-foreground">
                  Your site will be published here. Letters, numbers and dashes.
                </p>
              )}
            </div>

            <fieldset className="space-y-2" aria-describedby={errors.template ? "template-error" : undefined}>
              <legend className="text-sm font-medium">What kind of business?</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {TEMPLATES.map((t) => (
                  <label
                    key={t.value}
                    className={cn(
                      "flex cursor-pointer flex-col gap-1 rounded-lg border p-4 transition-colors hover:bg-accent",
                      template === t.value && "border-primary ring-1 ring-primary",
                    )}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <input
                        type="radio"
                        name="template"
                        value={t.value}
                        checked={template === t.value}
                        onChange={() => setTemplate(t.value)}
                        disabled={submitting}
                        className="accent-[var(--primary)]"
                      />
                      {t.label}
                    </span>
                    <span className="text-sm text-muted-foreground">{t.hint}</span>
                  </label>
                ))}
              </div>
              <FieldError id="template-error" message={errors.template} />
            </fieldset>

            <div className="space-y-2">
              <Label htmlFor="description">
                Describe your business <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Textarea
                id="description"
                placeholder="We sell fresh fruit juice and smoothies in Ikeja. Customers order on WhatsApp and pay by transfer."
                value={description}
                maxLength={2000}
                onChange={(e) => setDescription(e.target.value)}
                aria-invalid={Boolean(errors.description)}
                aria-describedby={errors.description ? "description-error" : undefined}
                disabled={submitting}
              />
              <FieldError id="description-error" message={errors.description} />
            </div>

            <div className="flex gap-3">
              <Button type="submit" disabled={submitting}>
                {submitting ? "Creating…" : "Create project"}
              </Button>
              <Button type="button" variant="outline" asChild>
                <Link href="/projects">Cancel</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
