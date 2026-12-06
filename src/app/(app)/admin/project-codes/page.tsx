import { redirect } from "next/navigation";

/** Renamed to Admin → Master codes. */
export default function ProjectCodesPage() {
  redirect("/admin/master-codes");
}
