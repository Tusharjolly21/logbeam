import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin/server";

export default async function AdminHome() {
  await requireAdmin();
  redirect("/admin/accounts");
}
