import { requireDashboardFilter } from "@/lib/community/server";
import { redirect } from "next/navigation";

// Семья уже управляется на первой вкладке детского кабинета.
export default async function FamilyPage() {
  await requireDashboardFilter();
  redirect("/dashboard/kids?tab=family");
}
