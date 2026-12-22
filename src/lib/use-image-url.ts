"use client";

import { useEffect, useState } from "react";
import { useApp } from "./app-context";
import { isLocalImage, localImageId } from "./offline/images";

/**
 * A link that can be shown for a stored picture. One picked on this device that
 * hasn't uploaded yet is read from the device.
 */
export function useImageUrl(url: string | null | undefined): string | null {
  const { db } = useApp();
  const [local, setLocal] = useState<{ for: string; src: string } | null>(null);

  useEffect(() => {
    if (!isLocalImage(url)) return;
    let src: string | null = null;
    let gone = false;
    void db.storage
      .image(localImageId(url))
      .then((image) => {
        if (gone || !image) return;
        src = URL.createObjectURL(new Blob([image.data], { type: image.type }));
        setLocal({ for: url, src });
      })
      .catch(() => {});
    return () => {
      gone = true;
      if (src) URL.revokeObjectURL(src);
    };
  }, [db, url]);

  if (!url) return null;
  if (!isLocalImage(url)) return url;
  return local?.for === url ? local.src : null;
}
