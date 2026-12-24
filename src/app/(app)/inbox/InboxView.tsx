"use client";

import { PageHeader } from "@/components/layout/PageHeader";
import { TaskList } from "@/components/tasks/TaskList";
import { TaskListSkeleton } from "@/components/tasks/TaskListSkeleton";
import { useTasks } from "@/lib/use-tasks";

const QUERY = { kind: "inbox" } as const;

/** Tasks with no date. They never lock, and can be scheduled at any time. */
export function InboxView() {
  const { tasks, loading, create, update, remove, reorder } = useTasks(QUERY);

  return (
    <>
      <PageHeader
        title="Inbox"
        subtitle="Tasks with no date yet. Capture them now, then schedule them later from the task."
      />
      {loading ? (
        <TaskListSkeleton />
      ) : (
        <>
          {tasks.length === 0 && (
            <p className="mb-2 text-secondary text-text-secondary">
              Capture tasks here when you don&apos;t know when you&apos;ll do them yet. Tap one to schedule it later.
            </p>
          )}
          <TaskList addTo={null} tasks={tasks} actions={{ create, update, remove, reorder }} rowMenu={false} />
        </>
      )}
    </>
  );
}
