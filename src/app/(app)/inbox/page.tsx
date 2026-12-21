import { redirect } from "next/navigation";

/** Unplanned (undated) tasks now sit under the list on the To do page. */
export default function InboxPage() {
  redirect("/today");
}
