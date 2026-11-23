import { redirect } from "next/navigation";

/** Merged into the Content workspace (docs/REDESIGN_PLAN.md); the old address keeps working. */
export default function Page() {
  redirect("/content?filter=review");
}
