"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FieldError } from "@/components/ui/field-error";
import { useApp } from "@/components/app/app-context";
import { apiFetch, ApiClientError, errorMessage } from "@/lib/client/api";
import type { ProjectDTO } from "@/lib/client/types";
import { updateProjectSchema } from "@/lib/validation/project";
import { useProject } from "./project-shell";

/** Settings tab: edit the business details the AI uses, or delete the project. */
export function ProjectSettings() {
  const { project, setProject } = useProject();
  return <ProjectEditor key={project.id} initial={project} onSaved={setProject} />;
}

/** Form state starts from the loaded project; after a save the server's copy becomes the new baseline. */
function ProjectEditor({ initial, onSaved }: { initial: ProjectDTO; onSaved: (p: ProjectDTO) => void }) {
  const { sitesDomain } = useApp();
  const router = useRouter();
  const [project, setProject] = useState(initial);
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? "");
  const [errors, setErrors] = useState<{ name?: string; description?: string }>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const dirty = name !== project.name || description !== (project.description ?? "");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaveError(null);
    setSaved(false);
    const input = { name, description: description.trim() === "" ? null : description };
    const parsed = updateProjectSchema.safeParse(input);
    if (!parsed.success) {
      const fe: typeof errors = {};
      for (const i of parsed.error.issues) fe[i.path[0] as "name" | "description"] ??= i.message;
      setErrors(fe);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const { data } = await apiFetch<ProjectDTO>(`/api/projects/${project.id}`, { method: "PATCH", json: parsed.data });
      setProject(data);
      onSaved(data);
      setName(data.name);
      setDescription(data.description ?? "");
      setSaved(true);
    } catch (err) {
      if (err instanceof ApiClientError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setSaveError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiFetch(`/api/projects/${project.id}`, { method: "DELETE" });
      router.push("/projects");
    } catch (err) {
      setDeleteError(errorMessage(err));
      setDeleting(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
          <CardDescription>The AI uses these when it builds your site.</CardDescription>
        </CardHeader>
        <CardContent>
          {saveError && (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{saveError}</AlertDescription>
            </Alert>
          )}
          <form onSubmit={save} noValidate className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="p-name">Business name</Label>
              <Input
                id="p-name"
                value={name}
                maxLength={80}
                onChange={(e) => {
                  setName(e.target.value);
                  setSaved(false);
                }}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "p-name-error" : undefined}
                disabled={saving}
              />
              <FieldError id="p-name-error" message={errors.name} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="p-desc">Business description</Label>
              <Textarea
                id="p-desc"
                value={description}
                maxLength={2000}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setSaved(false);
                }}
                aria-invalid={Boolean(errors.description)}
                aria-describedby={errors.description ? "p-desc-error" : undefined}
                disabled={saving}
              />
              <FieldError id="p-desc-error" message={errors.description} />
            </div>
            <div className="flex items-center gap-3">
              <Button type="submit" disabled={saving || !dirty}>
                {saving ? "Saving…" : "Save changes"}
              </Button>
              {saved && <span className="text-sm text-success" role="status">Saved.</span>}
            </div>
          </form>
          <dl className="mt-6 grid grid-cols-2 gap-4 border-t pt-4 text-sm">
            <div>
              <dt className="text-muted-foreground">Web address</dt>
              <dd>{project.slug}.{sitesDomain}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Created</dt>
              <dd>{new Date(project.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle>Delete project</CardTitle>
          <CardDescription>
            This removes the project from Xdosdev. Type <strong>{project.slug}</strong> to confirm.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {deleteError && (
            <Alert variant="destructive">
              <AlertDescription>{deleteError}</AlertDescription>
            </Alert>
          )}
          <Input
            aria-label="Type the web address to confirm deletion"
            value={confirmDelete}
            onChange={(e) => setConfirmDelete(e.target.value)}
            placeholder={project.slug}
            disabled={deleting}
          />
          <Button variant="destructive" onClick={remove} disabled={deleting || confirmDelete !== project.slug}>
            <Trash2 /> {deleting ? "Deleting…" : "Delete project"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
