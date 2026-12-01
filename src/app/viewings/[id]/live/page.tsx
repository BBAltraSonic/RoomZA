import { redirect } from "next/navigation";

/** Video viewings are no longer offered; older links land on the viewings list. */
export default function LiveViewingPage(): never {
  redirect("/viewings");
}
