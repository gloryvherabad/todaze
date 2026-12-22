/** The longest icon a habit can store (the database allows 16 characters). */
export const ICON_MAX_LENGTH = 16;

/**
 * The last character typed, as one whole emoji (a skin tone or a family stays
 * together), so a new one replaces the old. Null when there is nothing, or when
 * it is too long to store.
 */
export function lastCharacter(text: string): string | null {
  const parts =
    typeof Intl.Segmenter === "function"
      ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), (s) => s.segment)
      : Array.from(text);
  const last = parts.length ? parts[parts.length - 1] : null;
  return last && last.length <= ICON_MAX_LENGTH ? last : null;
}
