import type { CapacitorConfig } from "@capacitor/cli";

// The iOS app is a native shell that loads the deployed site, so auth,
// API routes and Supabase keep working with no static export.
// To point the app at another address, set CAP_SERVER_URL before `npx cap sync ios`.
const config: CapacitorConfig = {
  appId: "com.gloryvherabad.todaze", // fixed once the app is uploaded to App Store Connect
  appName: "todaze",
  webDir: "public", // unused when server.url is set, but required
  server: {
    url: process.env.CAP_SERVER_URL ?? "https://todaze.vercel.app",
    cleartext: false,
  },
  // The site fills the whole screen and pads around the notch and home bar
  // itself (viewport-fit=cover + env(safe-area-inset-*)), so no native inset.
  backgroundColor: "#ffffff",
  // limitsNavigationsToAppBoundDomains lets the site's service worker run, so the
  // app opens offline. It needs WKAppBoundDomains = todaze.vercel.app in Info.plist.
  ios: { contentInset: "never", backgroundColor: "#ffffff", limitsNavigationsToAppBoundDomains: true },
};

export default config;
