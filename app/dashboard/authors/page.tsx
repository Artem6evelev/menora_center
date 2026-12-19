import { redirect } from "next/navigation";
import { requireDashboardFilter } from "@/lib/community/server";
import { mediaReady } from "@/lib/media-write";
import { locale } from "@/lib/locale";
import {
  getAdminAuthorsList,
  authorCandidates,
} from "@/actions/authors.actions";
import AdminAuthorsClient from "@/components/dashboard/authors/admin-authors-client";
import { MediaUnavailable } from "@/components/dashboard/media-ui";

export default async function AdminAuthorsPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const actor = await requireDashboardFilter();
  if (actor.role !== "superadmin") redirect("/dashboard");
  if (!(await mediaReady())) return <MediaUnavailable />;

  const [authors, people] = await Promise.all([
    getAdminAuthorsList(),
    authorCandidates(),
  ]);
  return (
    <AdminAuthorsClient
      authors={authors}
      people={people}
      lang={locale((await searchParams).lang)}
    />
  );
}
