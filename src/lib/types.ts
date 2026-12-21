/** One of the preset pastel colors. */
export type NamedCategoryColor =
  | "gray"
  | "blue"
  | "green"
  | "pink"
  | "orange"
  | "purple"
  | "red"
  | "yellow";

/** A preset name, or any color picked with the color picker as "#rrggbb". */
export type CategoryColor = NamedCategoryColor | `#${string}`;

export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  timezone: string;
  week_starts_on: 0 | 1;
  created_at: string;
  updated_at: string;
};

export type Category = {
  id: string;
  user_id: string;
  name: string;
  color: CategoryColor;
  created_at: string;
};

export type Habit = {
  id: string;
  user_id: string;
  title: string;
  category_id: string | null;
  /** Dot color. Missing until migration 0015; null for habits made before it. */
  color?: CategoryColor | null;
  created_at: string;
};

/** A task you repeat now and then ("Recurring tasks" on the Habits page). */
export type ListTask = {
  id: string;
  user_id: string;
  title: string;
  category_id: string | null;
  created_at: string;
};

/** A named list of tasks you tick off inside it (Lists page). */
export type Checklist = {
  id: string;
  user_id: string;
  title: string;
  sort_order: number;
  created_at: string;
};

export type ChecklistItem = {
  id: string;
  user_id: string;
  checklist_id: string;
  title: string;
  is_done: boolean;
  sort_order: number;
  created_at: string;
};

export type Project = {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
  /** Cover image link. Missing until migration 0014. */
  image_url?: string | null;
  /** Goal date ("YYYY-MM-DD"). Missing until migration 0014. */
  target_date?: string | null;
};

export type Task = {
  id: string;
  user_id: string;
  category_id: string | null;
  /** Project the task belongs to. Missing until the projects migration (0007) has been run. */
  project_id?: string | null;
  /** Habit the task was added from, so renaming the habit updates it. Missing until migration 0009. */
  habit_id?: string | null;
  /** List task the task was added from, for its history. Missing until migration 0016. */
  list_task_id?: string | null;
  title: string;
  /** Time of day ("HH:MM" or "HH:MM:SS"), or null when the task has no time. */
  start_time: string | null;
  /** ISO date (YYYY-MM-DD). null means the task is in the Inbox. */
  scheduled_date: string | null;
  is_completed: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  /** Position in the list; lower comes first. */
  sort_order: number;
  /** Where the task came from. Missing until migration 0013. Was "tudu" until migration 0019. */
  source?: "todaze" | "google";
  description?: string | null;
  /** End time of day ("HH:MM" or "HH:MM:SS"), for imported events. */
  end_time?: string | null;
  location?: string | null;
  google_calendar_id?: string | null;
  google_event_id?: string | null;
  /** Link to the event in Google Calendar. */
  google_event_url?: string | null;
};

export type GoogleConnection = {
  google_email: string | null;
  connected_at: string;
  last_synced_at: string | null;
  last_sync_error: string | null;
};

export type GoogleCalendar = {
  user_id: string;
  calendar_id: string;
  summary: string;
  color: string | null;
  is_primary: boolean;
  selected: boolean;
};

export type WishlistStatus = "active" | "purchased";

export type WishlistItem = {
  id: string;
  user_id: string;
  item_name: string;
  image_url: string | null;
  product_url: string | null;
  /** Comes back from the database as a string (numeric column). */
  price: number | string | null;
  /** ISO 4217 code, e.g. "PHP". */
  currency: string;
  notes: string | null;
  status: WishlistStatus;
  /** Set by the database. Never changes. */
  created_at: string;
  /** Set by the database when the item is marked as purchased. */
  purchased_at: string | null;
  updated_at: string;
};
