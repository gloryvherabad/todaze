/**
 * Reads a value saved on this device. Falls back to the key used before the
 * app was renamed from tudu, and moves the value to the new key.
 */
export function readLocal(key: string): string | null {
  const value = localStorage.getItem(key);
  if (value !== null) return value;
  const oldKey = key.replace(/^todaze\./, "tudu.");
  const old = localStorage.getItem(oldKey);
  if (old !== null) {
    localStorage.setItem(key, old);
    localStorage.removeItem(oldKey);
  }
  return old;
}
