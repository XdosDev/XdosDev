"use client";

import { useRef, useState } from "react";
import { Download, ImagePlus, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FieldError } from "@/components/ui/field-error";
import { EmptyState } from "@/components/app/empty-state";
import { PaginationBar } from "@/components/app/pagination-bar";
import { apiFetch, ApiClientError, errorMessage, type PageMeta } from "@/lib/client/api";
import { useApiQuery } from "@/lib/client/use-api-query";
import type { PhotoDTO } from "@/lib/client/types";
import { ACCEPTED_PHOTO_MIME, photoLabelSchema } from "@/lib/validation/photos";
import { PHOTO_LIMITS } from "@/config/photos";
import { useProject } from "./project-shell";

const PAGE_SIZE = 24;
type PhotosMeta = PageMeta & { limit: number };

/** Photos tab: the owner uploads photos once; the AI uses them for products, services, logo and hero images. */
export function ProjectPhotos() {
  const { project } = useProject();
  const [page, setPage] = useState(1);
  const base = `/api/projects/${project.id}/photos`;
  const { data, meta, loading, error, reload } = useApiQuery<PhotoDTO[], PhotosMeta>(`${base}?page=${page}&pageSize=${PAGE_SIZE}`);
  const atLimit = Boolean(meta && meta.total >= meta.limit);

  return (
    <div className="max-w-5xl space-y-6">
      <UploadCard base={base} disabledReason={atLimit ? `You've reached ${PHOTO_LIMITS.maxPerProject} photos. Delete some to add more.` : null} onUploaded={() => (page === 1 ? reload() : setPage(1))} />

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>Your photos</CardTitle>
            <CardDescription>
              {meta ? `${meta.total} of ${meta.limit} photos. ` : ""}Ask the AI to use them, e.g. &ldquo;use the red tote photo for the Ankara tote bag&rdquo;.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild disabled={!meta?.total}>
            <a href={`${base}/export`} download>
              <Download /> Export CSV
            </a>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {error && (
            <Alert variant="destructive" className="mx-6 mb-4">
              <AlertDescription>
                {error}{" "}
                <button className="underline" onClick={reload}>
                  Try again
                </button>
              </AlertDescription>
            </Alert>
          )}
          {loading && !data ? (
            <div className="grid grid-cols-2 gap-4 px-6 pb-6 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true" aria-label="Loading photos">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="aspect-square" />
              ))}
            </div>
          ) : data && data.length > 0 ? (
            <>
              <ul className={`grid grid-cols-2 gap-4 px-6 pb-6 sm:grid-cols-3 lg:grid-cols-4 ${loading ? "opacity-60" : ""}`}>
                {data.map((p) => (
                  <PhotoTile key={p.id} photo={p} base={base} onChanged={reload} />
                ))}
              </ul>
              {meta && <PaginationBar meta={meta} onPage={setPage} disabled={loading} />}
            </>
          ) : (
            !error && (
              <EmptyState
                title="No photos yet"
                description="Upload photos of your products, services, shop or team. The AI will put them on your site when you ask."
                action={
                  <Button onClick={() => document.getElementById("photo-file")?.click()}>
                    <ImagePlus /> Choose a photo
                  </Button>
                }
              />
            )
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function UploadCard({ base, disabledReason, onUploaded }: { base: string; disabledReason: string | null; onUploaded: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState("");
  const [errors, setErrors] = useState<{ file?: string; label?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [done, setDone] = useState(false);

  function pick(f: File | null) {
    setDone(false);
    setFile(f);
    if (!f) return setErrors((e) => ({ ...e, file: undefined }));
    if (!(ACCEPTED_PHOTO_MIME as readonly string[]).includes(f.type)) return setErrors((e) => ({ ...e, file: "Use a JPEG, PNG or WebP photo." }));
    if (f.size > PHOTO_LIMITS.maxBytes) return setErrors((e) => ({ ...e, file: "That photo is larger than 2 MB. Send a smaller copy (e.g. from WhatsApp)." }));
    setErrors((e) => ({ ...e, file: undefined }));
    if (!label) setLabel(f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").slice(0, PHOTO_LIMITS.maxLabelChars));
  }

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setDone(false);
    const next: typeof errors = {};
    if (!file) next.file = "Choose a photo to upload.";
    else if (errors.file) next.file = errors.file;
    const l = photoLabelSchema.safeParse(label);
    if (!l.success) next.label = l.error.issues[0]!.message;
    setErrors(next);
    if (next.file || next.label || !file || !l.success) return;

    const body = new FormData();
    body.set("file", file);
    body.set("label", l.data);
    setUploading(true);
    try {
      await apiFetch<PhotoDTO>(base, { method: "POST", body });
      setFile(null);
      setLabel("");
      if (fileRef.current) fileRef.current.value = "";
      setDone(true);
      onUploaded();
    } catch (err) {
      if (err instanceof ApiClientError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(errorMessage(err));
    } finally {
      setUploading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add a photo</CardTitle>
        <CardDescription>JPEG, PNG or WebP, up to 2 MB. Say what it shows so the AI picks the right one and visitors using screen readers know too.</CardDescription>
      </CardHeader>
      <CardContent>
        {disabledReason && (
          <Alert className="mb-4">
            <AlertDescription>{disabledReason}</AlertDescription>
          </Alert>
        )}
        {formError && (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
        <form onSubmit={upload} noValidate className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
          <div className="space-y-2">
            <Label htmlFor="photo-file">Photo</Label>
            <Input
              id="photo-file"
              ref={fileRef}
              type="file"
              accept={ACCEPTED_PHOTO_MIME.join(",")}
              onChange={(e) => pick(e.target.files?.[0] ?? null)}
              aria-invalid={Boolean(errors.file)}
              aria-describedby={errors.file ? "photo-file-error" : undefined}
              disabled={uploading || Boolean(disabledReason)}
            />
            <FieldError id="photo-file-error" message={errors.file} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="photo-label">What it shows</Label>
            <Input
              id="photo-label"
              value={label}
              maxLength={PHOTO_LIMITS.maxLabelChars}
              placeholder="Red Ankara tote bag"
              onChange={(e) => {
                setLabel(e.target.value);
                setErrors((x) => ({ ...x, label: undefined }));
              }}
              aria-invalid={Boolean(errors.label)}
              aria-describedby={errors.label ? "photo-label-error" : undefined}
              disabled={uploading || Boolean(disabledReason)}
            />
            <FieldError id="photo-label-error" message={errors.label} />
          </div>
          <div className="space-y-2">
            <span className="hidden text-sm sm:block">&nbsp;</span>
            <Button type="submit" disabled={uploading || Boolean(disabledReason)}>
              <ImagePlus /> {uploading ? "Uploading…" : "Upload"}
            </Button>
          </div>
        </form>
        {done && (
          <p className="mt-3 text-sm text-success" role="status">
            Photo added. It will appear in your preview within a few seconds.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function PhotoTile({ photo, base, onChanged }: { photo: PhotoDTO; base: string; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(photo.label);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function saveLabel(e: React.FormEvent) {
    e.preventDefault();
    const l = photoLabelSchema.safeParse(label);
    if (!l.success) return setError(l.error.issues[0]!.message);
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`${base}/${photo.id}`, { method: "PATCH", json: { label: l.data } });
      setEditing(false);
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`${base}/${photo.id}`, { method: "DELETE" });
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <li className="flex flex-col overflow-hidden rounded-lg border">
      {/* eslint-disable-next-line @next/next/no-img-element -- authenticated API image, not a static asset */}
      <img src={`${base}/${photo.id}/file`} alt={photo.label} loading="lazy" className="aspect-square w-full bg-muted object-cover" />
      <div className="flex flex-1 flex-col gap-2 p-3 text-sm">
        {editing ? (
          <form onSubmit={saveLabel} className="space-y-2">
            <Input aria-label="What it shows" value={label} maxLength={PHOTO_LIMITS.maxLabelChars} onChange={(e) => setLabel(e.target.value)} disabled={busy} autoFocus />
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={busy}>
                {busy ? "Saving…" : "Save"}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => { setEditing(false); setLabel(photo.label); setError(null); }} disabled={busy}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <p className="font-medium leading-snug">{photo.label}</p>
        )}
        <p className="text-xs text-muted-foreground">{Math.round(photo.sizeBytes / 1024)} KB</p>
        {error && <p className="text-xs text-destructive">{error}</p>}
        {!editing && (
          <div className="mt-auto flex flex-wrap gap-1">
            <Button size="sm" variant="ghost" onClick={() => setEditing(true)} disabled={busy} aria-label={`Rename ${photo.label}`}>
              <Pencil /> Rename
            </Button>
            {confirming ? (
              <>
                <Button size="sm" variant="destructive" onClick={remove} disabled={busy}>
                  {busy ? "Deleting…" : "Delete"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>
                  Keep
                </Button>
              </>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setConfirming(true)} disabled={busy} aria-label={`Delete ${photo.label}`}>
                <Trash2 /> Delete
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
