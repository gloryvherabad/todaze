import { redirect } from "next/navigation";

/** The old Lists page held recurring tasks, which now have their own page. */
export default function ListsPage() {
  redirect("/recurring");
}
