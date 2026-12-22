"use client";

import { readLocal } from "@/lib/local-store";
import { useEffect, useId, useRef, useState } from "react";
import { ImagePlus, Link2, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { cn } from "@/lib/cn";
import { isLocalImage } from "@/lib/offline/images";
import type { WishlistItem } from "@/lib/types";
import { useImageUrl } from "@/lib/use-image-url";
import { CURRENCIES, isValidUrl, MAX_IMAGE_BYTES, normalizeUrl } from "@/lib/wishlist";

export type WishlistFormValues = {
  item_name: string;
  /** Image link to keep or use. Ignored when imageFile is set. */
  image_url: string | null;
  /** A new image to upload. */
  imageFile: File | null;
  product_url: string | null;
  price: number | null;
  currency: string;
  notes: string | null;
};

const CURRENCY_KEY = "todaze.wishlist.currency";
const inputClass =
  "mt-1 h-10 max-md:h-touch w-full rounded-md border border-border-strong bg-bg px-3 text-body focus:border-primary focus:outline-none aria-invalid:border-error";

type Field = "name" | "imageUrl" | "productUrl" | "price" | "file";

/**
 * Add an item to the wishlist, or edit one. Adding starts with just the
 * product link: its name, price and photo are read from the page and shown
 * in the form, to check and edit before saving.
 */
export function WishlistFormDialog({
  open,
  item,
  onClose,
  onSave,
}: {
  open: boolean;
  /** null = add a new item */
  item: WishlistItem | null;
  onClose: () => void;
  /** Returns an error message to show, or null on success. */
  onSave: (values: WishlistFormValues) => Promise<string | null>;
}) {
  const [name, setName] = useState("");
  const [imageMode, setImageMode] = useState<"upload" | "link">("upload");
  const [imageUrl, setImageUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [productUrl, setProductUrl] = useState("");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState("PHP");
  const [notes, setNotes] = useState("");
  // Set when an uploaded image is removed while editing.
  const [removedUpload, setRemovedUpload] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Adding: "link" asks for the product link first, "details" is the full form.
  const [step, setStep] = useState<"link" | "details">("details");
  const [fetching, setFetching] = useState(false);
  const attempt = useRef(0);
  // What happened when reading the link, shown above the form.
  const [notice, setNotice] = useState<{ text: string; tone: "info" | "error" } | null>(null);
  // Guards against a double click or Enter + click saving twice.
  const savingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ids = {
    name: useId(),
    imageUrl: useId(),
    file: useId(),
    productUrl: useId(),
    price: useId(),
    currency: useId(),
    notes: useId(),
  };

  useEffect(() => {
    if (!open) return;
    setName(item?.item_name ?? "");
    const linked = !!item && isLinkMode(item);
    setImageUrl(linked ? (item?.image_url ?? "") : "");
    setImageMode(linked ? "link" : "upload");
    setFile(null);
    setRemovedUpload(false);
    setProductUrl(item?.product_url ?? "");
    setPrice(item?.price != null ? String(item.price) : "");
    setCurrency(item?.currency ?? readLocal(CURRENCY_KEY) ?? "PHP");
    setNotes(item?.notes ?? "");
    setErrors({});
    setFormError(null);
    setStep(item ? "details" : "link");
    setNotice(null);
    setFetching(false);
    // Each form opening gets a new number; an answer for an older one is dropped.
    attempt.current += 1;
  }, [open, item]);

  /** Reads the product link and fills the form with what the page says. */
  const fetchDetails = async () => {
    const link = productUrl.trim();
    if (!link || !isValidUrl(normalizeUrl(link))) {
      setErrors((e) => ({ ...e, productUrl: "Enter a full product link, like https://store.com/item." }));
      return;
    }
    if (!navigator.onLine) {
      setProductUrl(normalizeUrl(link));
      setNotice({ text: "You're offline, so the details can't be fetched. Fill them in below, and the item syncs later.", tone: "info" });
      setStep("details");
      return;
    }
    setFetching(true);
    const mine = attempt.current;
    let found: { title?: string | null; image?: string | null; price?: number | null; currency?: string | null; error?: string } = {};
    try {
      const res = await fetch("/api/link-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: normalizeUrl(link) }),
      });
      found = await res.json().catch(() => ({ error: "Couldn't read that page." }));
    } catch {
      found = { error: "Couldn't reach the page. Check your connection." };
    }
    setFetching(false);
    if (mine !== attempt.current) return;
    setProductUrl(normalizeUrl(link));
    if (found.title) setName(found.title);
    if (found.image) {
      setImageMode("link");
      setImageUrl(found.image);
    }
    if (found.price != null) setPrice(String(found.price));
    if (found.currency) setCurrency(found.currency);
    const got = [found.title && "name", found.price != null && "price", found.image && "photo"].filter(Boolean) as string[];
    setNotice(
      found.error || got.length === 0
        ? { text: `${found.error ?? "The page didn't share its details."} Fill them in below.`, tone: "error" }
        : {
            text: `Filled in the ${got.join(", ").replace(/, ([^,]*)$/, " and $1")} from the link. Check them and edit anything before saving.`,
            tone: "info",
          },
    );
    setStep("details");
  };

  // Preview for a picked file.
  useEffect(() => {
    if (!file) return setFilePreview(null);
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // When editing an item whose image was uploaded, the upload tab keeps showing it.
  const keptUpload = item?.image_url && !isLinkMode(item) && !removedUpload ? item.image_url : null;
  const keptSrc = useImageUrl(keptUpload);
  const uploadPreview = filePreview ?? keptSrc;

  const check = (field: Field): string | undefined => {
    switch (field) {
      case "name":
        return name.trim() ? undefined : "Give the item a name.";
      case "imageUrl":
        return imageMode === "link" && imageUrl.trim() && !isValidUrl(normalizeUrl(imageUrl))
          ? "Enter a full image link, like https://example.com/photo.jpg."
          : undefined;
      case "productUrl":
        return productUrl.trim() && !isValidUrl(normalizeUrl(productUrl))
          ? "Enter a full product link, like https://store.com/item."
          : undefined;
      case "price": {
        if (!price.trim()) return undefined;
        const n = Number(price);
        return Number.isFinite(n) && n >= 0 && n < 10_000_000_000 ? undefined : "Enter a price of 0 or more, like 49.99.";
      }
      default:
        return undefined;
    }
  };

  const validateOnBlur = (field: Field) => setErrors((e) => ({ ...e, [field]: check(field) }));
  const clearError = (field: Field) => errors[field] && setErrors((e) => ({ ...e, [field]: undefined }));

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      setErrors((e) => ({ ...e, file: "Pick an image file (JPG, PNG, WebP or GIF)." }));
      return;
    }
    if (f.size > MAX_IMAGE_BYTES) {
      setErrors((e) => ({ ...e, file: "Pick an image under 5 MB." }));
      return;
    }
    setErrors((e) => ({ ...e, file: undefined }));
    setFile(f);
  };

  const save = async () => {
    if (savingRef.current) return;
    const all: Field[] = ["name", "imageUrl", "productUrl", "price"];
    const found = Object.fromEntries(all.map((f) => [f, check(f)]));
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;

    savingRef.current = true;
    setSaving(true);
    setFormError(null);
    localStorage.setItem(CURRENCY_KEY, currency);
    const err = await onSave({
      item_name: name.trim(),
      image_url: imageMode === "link" ? (imageUrl.trim() ? normalizeUrl(imageUrl) : null) : file ? null : keptUpload,
      imageFile: imageMode === "upload" ? file : null,
      product_url: productUrl.trim() ? normalizeUrl(productUrl) : null,
      price: price.trim() ? Math.round(Number(price) * 100) / 100 : null,
      currency,
      notes: notes.trim() || null,
    });
    savingRef.current = false;
    setSaving(false);
    if (err) setFormError(err);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={item ? "Edit item" : "Add to Wishlist"}
      footer={
        step === "link" ? (
          <>
            <Button
              onClick={() => {
                setNotice(null);
                setStep("details");
              }}
            >
              Fill in by hand
            </Button>
            <Button variant="primary" loading={fetching} onClick={() => void fetchDetails()}>
              Get details
            </Button>
          </>
        ) : (
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={() => void save()}>
              {item ? "Save changes" : "Save to Wishlist"}
            </Button>
          </>
        )
      }
    >
      {step === "link" ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void fetchDetails();
          }}
        >
          <label htmlFor={ids.productUrl} className="block text-label text-text-secondary">
            Product link
          </label>
          <div className="relative">
            <Link2 className="pointer-events-none absolute top-1/2 left-3 mt-0.5 size-4 -translate-y-1/2 text-text-secondary" aria-hidden />
            <input
              id={ids.productUrl}
              type="url"
              inputMode="url"
              autoFocus
              value={productUrl}
              maxLength={2000}
              placeholder="Paste a link from any store"
              aria-invalid={!!errors.productUrl}
              aria-describedby={`${ids.productUrl}-hint${errors.productUrl ? ` ${ids.productUrl}-err` : ""}`}
              onChange={(e) => {
                setProductUrl(e.target.value);
                clearError("productUrl");
              }}
              className={cn(inputClass, "pl-9")}
            />
          </div>
          <FieldError id={`${ids.productUrl}-err`} text={errors.productUrl} />
          <p id={`${ids.productUrl}-hint`} className="mt-2 text-secondary text-text-secondary">
            We&apos;ll get the item&apos;s name, price and photo so you can check them before saving.
          </p>
          <button type="submit" hidden aria-hidden tabIndex={-1} />
        </form>
      ) : (
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex max-h-[60dvh] flex-col gap-4 overflow-y-auto px-0.5 pb-0.5"
      >
        {notice && (
          <p
            role="status"
            className={cn(
              "rounded-md px-3 py-2 text-secondary",
              notice.tone === "error" ? "bg-error-light text-error" : "bg-surface text-text-secondary",
            )}
          >
            {notice.text}
          </p>
        )}
        <div>
          <label htmlFor={ids.name} className="block text-label text-text-secondary">
            Item name
          </label>
          <input
            id={ids.name}
            autoFocus
            value={name}
            maxLength={200}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? `${ids.name}-err` : undefined}
            onBlur={() => validateOnBlur("name")}
            onChange={(e) => {
              setName(e.target.value);
              clearError("name");
            }}
            className={inputClass}
          />
          <FieldError id={`${ids.name}-err`} text={errors.name} />
        </div>

        <fieldset>
          <legend className="block text-label text-text-secondary">Image (optional)</legend>
          <div role="tablist" aria-label="Image source" className="mt-1 inline-flex rounded-md bg-surface p-0.5">
            {(["upload", "link"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={imageMode === m}
                onClick={() => setImageMode(m)}
                className={cn(
                  "relative tap h-8 rounded-sm px-3 text-secondary font-medium",
                  imageMode === m ? "bg-bg text-text shadow-popover" : "text-text-secondary hover:text-text",
                )}
              >
                {m === "upload" ? "Upload" : "Image link"}
              </button>
            ))}
          </div>

          {imageMode === "upload" ? (
            <div className="mt-2">
              {uploadPreview ? (
                <div className="relative w-fit">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={uploadPreview} alt="" className="h-28 w-28 rounded-md object-cover" />
                  <button
                    type="button"
                    aria-label="Remove image"
                    onClick={() => {
                      setFile(null);
                      setRemovedUpload(true);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    className="absolute tap -top-2 -right-2 inline-flex size-6 items-center justify-center rounded-full bg-primary text-on-primary"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </div>
              ) : (
                <label
                  htmlFor={ids.file}
                  className="flex h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border-strong text-secondary text-text-secondary hover:bg-hover"
                >
                  <ImagePlus className="size-5" aria-hidden />
                  Choose an image (up to 5 MB)
                </label>
              )}
              <input
                ref={fileInputRef}
                id={ids.file}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                className="sr-only"
                onChange={(e) => pickFile(e.target.files?.[0])}
              />
              <FieldError id={`${ids.file}-err`} text={errors.file} />
            </div>
          ) : (
            <div className="mt-2">
              <label htmlFor={ids.imageUrl} className="sr-only">
                Image link
              </label>
              <input
                id={ids.imageUrl}
                type="url"
                inputMode="url"
                value={imageUrl}
                maxLength={2000}
                placeholder="https://"
                aria-invalid={!!errors.imageUrl}
                aria-describedby={errors.imageUrl ? `${ids.imageUrl}-err` : undefined}
                onBlur={() => validateOnBlur("imageUrl")}
                onChange={(e) => {
                  setImageUrl(e.target.value);
                  clearError("imageUrl");
                }}
                className={cn(inputClass, "mt-0")}
              />
              <FieldError id={`${ids.imageUrl}-err`} text={errors.imageUrl} />
            </div>
          )}
        </fieldset>

        <div>
          <label htmlFor={ids.productUrl} className="block text-label text-text-secondary">
            Product link (optional)
          </label>
          <input
            id={ids.productUrl}
            type="url"
            inputMode="url"
            value={productUrl}
            maxLength={2000}
            placeholder="https://"
            aria-invalid={!!errors.productUrl}
            aria-describedby={errors.productUrl ? `${ids.productUrl}-err` : undefined}
            onBlur={() => validateOnBlur("productUrl")}
            onChange={(e) => {
              setProductUrl(e.target.value);
              clearError("productUrl");
            }}
            className={inputClass}
          />
          <FieldError id={`${ids.productUrl}-err`} text={errors.productUrl} />
        </div>

        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor={ids.price} className="block text-label text-text-secondary">
              Price (optional)
            </label>
            <input
              id={ids.price}
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={price}
              aria-invalid={!!errors.price}
              aria-describedby={errors.price ? `${ids.price}-err` : undefined}
              onBlur={() => validateOnBlur("price")}
              onChange={(e) => {
                setPrice(e.target.value);
                clearError("price");
              }}
              className={inputClass}
            />
          </div>
          <div className="w-28 shrink-0">
            <label htmlFor={ids.currency} className="block text-label text-text-secondary">
              Currency
            </label>
            <select id={ids.currency} value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputClass}>
              {(CURRENCIES.includes(currency) ? CURRENCIES : [currency, ...CURRENCIES]).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
        <FieldError id={`${ids.price}-err`} text={errors.price} className="-mt-3" />

        <div>
          <label htmlFor={ids.notes} className="block text-label text-text-secondary">
            Notes (optional)
          </label>
          <textarea
            id={ids.notes}
            value={notes}
            maxLength={2000}
            rows={3}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1 w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body focus:border-primary focus:outline-none"
          />
        </div>

        {formError && (
          <p role="alert" className="rounded-md bg-error-light px-3 py-2 text-secondary text-error">
            {formError}
          </p>
        )}
        {/* Lets Enter in a text field save the form. */}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
      )}
    </Dialog>
  );
}

/** True when the item's image is an outside link rather than an upload. */
function isLinkMode(item: WishlistItem) {
  return !!item.image_url && !isLocalImage(item.image_url) && !item.image_url.includes("/storage/v1/object/public/");
}

function FieldError({ id, text, className }: { id: string; text?: string; className?: string }) {
  if (!text) return null;
  return (
    <p id={id} role="alert" className={cn("mt-1 text-secondary text-error", className)}>
      {text}
    </p>
  );
}
