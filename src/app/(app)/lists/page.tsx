import { redirect } from "next/navigation";

/** The old Lists page; its recurring tasks now live on the Habits page. */
export default function ListsPage() {
  redirect("/habits");
}
