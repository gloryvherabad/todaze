import type { CapacitorConfig } from "@capacitor/cli";

// The iOS app is a native shell that loads the deployed site, so auth,
// API routes and Supabase keep working with no static export.
// To point the app at another address, set CAP_SERVER_URL before `npx cap sync ios`.
const config: CapacitorConfig = {
  appId: "com.gloryvherabad.todaze", // fixed once the app is uploaded to App Store Connect
  appName: "todaze",
  webDir: "public", // unused when server.url is set, but required
  server: {
    url: process.env.CAP_SERVER_URL ?? "https://todaze-app.vercel.app",
    cleartext: false,
  },
  ios: { contentInset: "always" },
};

export default config;
