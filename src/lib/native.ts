import { Capacitor } from "@capacitor/core";

/** True inside the iOS app (the Capacitor shell), false in a normal browser. */
export function isNativeApp(): boolean {
  return typeof window !== "undefined" && Capacitor.isNativePlatform();
}

/** The app's URL scheme. Register it in Xcode: target App > Info > URL Types. */
export const APP_SCHEME = "todaze";
