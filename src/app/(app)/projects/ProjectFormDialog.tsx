"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useImageUrl } from "@/lib/use-image-url";
import { MAX_IMAGE_BYTES, type ProjectFormValues } from "@/lib/projects";
import type { Project } from "@/lib/types";

/** Create a list, or edit its name, image and target date. */
export function ProjectFormDialog({
  open,
  project,
  onClose,
  onSave,
}: {
  open: boolean;
  /** null = create a new project */
  project: Project | null;
  onClose: () => void;
  /** Returns an error message to show, or null on success. */
  onSave: (values: ProjectFormValues) => Promise<string | null>;
}) {
  const [name, setName] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [keptImage, setKeptImage] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameId = useId();
  const errorId = useId();
  const dateId = useId();
  const fileId = useId();

  useEffect(() => {
    if (!open) return;
    setName(project?.name ?? "");
    setTargetDate(project?.target_date ?? "");
    setKeptImage(project?.image_url ?? null);
    setFile(null);
    setError(null);
    setFileError(null);
  }, [open, project]);

  useEffect(() => {
    if (!file) return setFilePreview(null);
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const keptSrc = useImageUrl(keptImage);
  const preview = filePreview ?? keptSrc;

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return setFileError("Pick an image file (JPG, PNG, WebP or GIF).");
    if (f.size > MAX_IMAGE_BYTES) return setFileError("Pick an image under 5 MB.");
    setFileError(null);
    setFile(f);
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Give the goal a name.");
      return;
    }
    setSaving(true);
    const err = await onSave({
      name: trimmed,
      target_date: targetDate || null,
      image_url: file ? null : keptImage,
      imageFile: file,
    });
    setSaving(false);
    if (err) setError(err);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={project ? "Edit goal" : "New goal"}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={saving} onClick={save}>
            {project ? "Save changes" : "Create goal"}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div>
          <label htmlFor={nameId} className="block text-label text-text-secondary">
            List name
          </label>
          <input
            id={nameId}
            autoFocus
            value={name}
            maxLength={100}
            aria-invalid={!!error}
            aria-describedby={error ? errorId : undefined}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            className="mt-1 h-10 max-md:h-touch w-full rounded-md border border-border-strong bg-bg px-3 text-body focus:border-primary focus:outline-none aria-invalid:border-error"
          />
          {error && (
            <p id={errorId} role="alert" className="mt-1 text-secondary text-error">
              {error}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={dateId} className="block text-label text-text-secondary">
            Target date (optional)
          </label>
          <input
            id={dateId}
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="mt-1 h-10 max-md:h-touch w-full rounded-md border border-border-strong bg-bg px-3 text-body focus:border-primary focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor={fileId} className="block text-label text-text-secondary">
            Image (optional)
          </label>
          <input
            ref={fileInputRef}
            id={fileId}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            className="sr-only"
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <div className="mt-1 flex items-center gap-3">
            {preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="" className="size-16 rounded-md object-cover" />
            )}
            <Button size="sm" onClick={() => fileInputRef.current?.click()}>
              <ImagePlus className="size-4" aria-hidden />
              {preview ? "Change image" : "Add image"}
            </Button>
            {preview && (
              <Button
                size="sm"
                onClick={() => {
                  setFile(null);
                  setKeptImage(null);
                }}
              >
                <X className="size-4" aria-hidden />
                Remove
              </Button>
            )}
          </div>
          {fileError && (
            <p role="alert" className="mt-1 text-secondary text-error">
              {fileError}
            </p>
          )}
        </div>
      </form>
    </Dialog>
  );
}
