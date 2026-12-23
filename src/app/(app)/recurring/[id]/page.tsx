import type { Metadata } from "next";
import { HabitsView } from "../../habits/HabitsView";

export const metadata: Metadata = { title: "Checklist" };

/** One checklist group: its name is the title, its tasks are the list. */
export default async function RecurringGroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <HabitsView kind="recurring" groupId={id} />;
}
