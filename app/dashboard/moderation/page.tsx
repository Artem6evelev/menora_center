import { requireDashboardFilter } from "@/lib/community/server";
import { isStaff } from "@/lib/community/policy";
import { mediaReady } from "@/lib/media-write";
import { MediaUnavailable } from "@/components/dashboard/media-ui";
import { redirect } from "next/navigation";
import { getPendingContent } from "@/actions/moderation.actions";
import ModerationClient from "@/components/dashboard/ModerationClient";

export default async function ModerationPage() {
  const actor = await requireDashboardFilter();
  if (!isStaff(actor)) redirect("/dashboard");
  if (!(await mediaReady())) return <MediaUnavailable />;

  const pending = await getPendingContent();

  return (
    <div className="max-w-5xl mx-auto w-full sm:p-6 text-neutral-950 dark:text-neutral-100">
      <div className="mb-8">
        <h1 className="text-3xl font-black">Модерация контента</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-2">
          Материалы от спикеров, ожидающие проверки перед публикацией.
        </p>
      </div>
      <ModerationClient pendingData={pending} />
    </div>
  );
}
