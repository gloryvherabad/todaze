"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useApp } from "./app-context";
import type { TableName } from "./offline/types";
import type { Category, Habit, ListTask, Profile, Project, Task, WishlistItem } from "./types";

type RowOf = {
  profiles: Profile;
  categories: Category;
  habits: Habit;
  list_tasks: ListTask;
  projects: Project;
  wishlist_items: WishlistItem;
  tasks: Task;
};

/**
 * Every row of a table, from this device. Updates by itself when anything
 * changes: here, in another tab, or on another device after a sync.
 * Tasks include deleted ones (deleted_at is set).
 */
export function useRows<T extends TableName>(table: T): { rows: RowOf[T][]; loading: boolean; setupNeeded: boolean } {
  const { db } = useApp();
  const get = useCallback(() => db.rows<RowOf[T]>(table), [db, table]);
  const rows = useSyncExternalStore(db.subscribe, get, get);
  const isLoaded = () => db.isLoaded(table);
  const isMissing = () => !!db.meta.missing[table];
  return {
    rows,
    loading: !useSyncExternalStore(db.subscribe, isLoaded, isLoaded),
    setupNeeded: useSyncExternalStore(db.subscribe, isMissing, isMissing),
  };
}

/** One saved message for a change that couldn't be stored on this device. */
export const STORAGE_ERROR = "Couldn't save on this device. Free up some storage space and try again.";
