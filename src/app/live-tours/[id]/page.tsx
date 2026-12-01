import { redirect } from "next/navigation";

/** Live video tours are no longer offered; older links land on the map of homes. */
export default function LiveTourPage(): never {
  redirect("/");
}
