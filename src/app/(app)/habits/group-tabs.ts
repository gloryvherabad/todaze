import type { Category } from "@/lib/types";

/** The "All" tab. */
export const ALL = "all";
/** The "Ungrouped" tab. */
export const UNCAT = "uncategorized";

/** A row with no group, or with a group that no longer exists, is ungrouped. */
export function isUncat(x: { category_id: string | null }, categories: Category[]) {
  return !x.category_id || !categories.some((c) => c.id === x.category_id);
}

/**
 * Group tabs for one kind: All, one per group it uses, then Ungrouped last.
 * A group with none of its items is hidden. If the open tab empties out, fall back to All.
 */
export function groupTabs<T extends { category_id: string | null }>(xs: T[], active: string, categories: Category[]) {
  const countIn = (id: string) => xs.filter((x) => x.category_id === id).length;
  const uncat = xs.filter((x) => isUncat(x, categories));
  const groupsInUse = categories.filter((c) => countIn(c.id) > 0);
  const showUncatTab = uncat.length > 0 && groupsInUse.length > 0;
  const activeGroup = groupsInUse.find((c) => c.id === active) ?? null;
  // Ungrouped stays its own view even when it's empty, so a group page never falls back to the All list.
  const onUncat = !activeGroup && active === UNCAT;
  return {
    activeGroup,
    onUncat,
    tab: activeGroup ? activeGroup.id : onUncat ? UNCAT : ALL,
    shown: activeGroup ? xs.filter((x) => x.category_id === activeGroup.id) : onUncat ? uncat : active === ALL ? xs : [],
    tabs: [
      { id: ALL, name: "All", count: xs.length },
      ...groupsInUse.map((c) => ({ id: c.id, name: c.name, count: countIn(c.id), color: c.color })),
      ...(showUncatTab ? [{ id: UNCAT, name: "Ungrouped", count: uncat.length }] : []),
    ],
  };
}

export type GroupTabs = ReturnType<typeof groupTabs>;
