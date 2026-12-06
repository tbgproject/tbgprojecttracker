import { redirect } from "next/navigation";

/** Lifecycle templates now live inside Admin → Master codes. */
export default function TemplatesPage() {
  redirect("/admin/master-codes?tab=templates");
}
