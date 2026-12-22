import { imageChange } from "@/lib/offline/images";
import type { LocalDb, WriteResult } from "@/lib/offline/local-db";
import type { Project } from "@/lib/types";
import { MAX_IMAGE_BYTES } from "@/lib/wishlist";

/** Lists (called "projects" in the database). */
export { MAX_IMAGE_BYTES };

export type ProjectFormValues = {
  name: string;
  /** "YYYY-MM-DD" or null for no target date. */
  target_date: string | null;
  /** Current image to keep (null when none or removed). Ignored when imageFile is set. */
  image_url: string | null;
  /** A new image to upload. */
  imageFile: File | null;
};

/** Creates a list, or saves changes to one. A new image is stored here and uploads when it syncs. */
export async function saveProject(db: LocalDb, project: Project | null, values: ProjectFormValues): Promise<WriteResult<Project>> {
  const { imageFile, ...fields } = values;
  const { image_url, ...rest } = fields;
  const image = await imageChange(project && db.get<Project>("projects", project.id), project, image_url, imageFile);
  const row = { ...rest, ...image.fields };
  return project
    ? db.update<Project>("projects", project.id, row, image.opts)
    : db.insert<Project>("projects", row, image.opts);
}

/** Whole days from `from` to `to` (both "YYYY-MM-DD"). Negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** "12 days left", "Due today", "3 days overdue". */
export function daysLeftLabel(target: string, today: string): { text: string; overdue: boolean } {
  const d = daysBetween(today, target);
  if (d === 0) return { text: "Due today", overdue: false };
  if (d > 0) return { text: `${d} ${d === 1 ? "day" : "days"} left`, overdue: false };
  return { text: `${-d} ${d === -1 ? "day" : "days"} overdue`, overdue: true };
}
