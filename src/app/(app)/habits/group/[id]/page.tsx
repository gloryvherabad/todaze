import type { Metadata } from "next";
import { GroupHistoryView } from "./GroupHistoryView";

export const metadata: Metadata = { title: "Habit group" };

export default async function HabitGroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GroupHistoryView id={id} />;
}
