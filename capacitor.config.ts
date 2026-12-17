import type { CapacitorConfig } from "@capacitor/cli";

// The iOS app is a native shell that loads the deployed site, so auth,
// API routes and Supabase keep working with no static export.
// Set CAP_SERVER_URL to your production URL before running `npx cap sync ios`.
const config: CapacitorConfig = {
  appId: "com.example.todaze", // change to your own bundle ID
  appName: "Todaze",
  webDir: "public", // unused when server.url is set, but required
  server: {
    url: process.env.CAP_SERVER_URL ?? "https://your-app.vercel.app",
    cleartext: false,
  },
  ios: { contentInset: "always" },
};

export default config;
