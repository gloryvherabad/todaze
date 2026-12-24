import type { Metadata } from "next";
import { MoreView } from "@/components/layout/MoreView";

export const metadata: Metadata = { title: "Profile" };

export default function MorePage() {
  return <MoreView />;
}
