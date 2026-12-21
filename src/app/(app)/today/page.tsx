import type { Metadata } from "next";
import { Suspense } from "react";
import { TaskListSkeleton } from "@/components/tasks/TaskListSkeleton";
import { TodayView } from "./TodayView";

export const metadata: Metadata = { title: "To do" };

export default function TodayPage() {
  return (
    <Suspense fallback={<TaskListSkeleton />}>
      <TodayView />
    </Suspense>
  );
}
