import type { Metadata } from "next";
import { HabitsView } from "../habits/HabitsView";

export const metadata: Metadata = { title: "Checklists" };

/** Recurring tasks: things you do now and then, with when you last did each one. */
export default function RecurringPage() {
  return <HabitsView kind="recurring" />;
}
