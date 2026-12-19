import { redirect } from "next/navigation";
import { requireDashboardFilter } from "@/lib/community/server";
import { locale } from "@/lib/locale";
import { mediaReady } from "@/lib/media-write";
import { getAdminVideos } from "@/actions/video";
import { getAdminAuthorsList } from "@/actions/authors.actions";
import AdminVideosClient from "@/components/dashboard/admin-videos-client";
import { MediaUnavailable } from "@/components/dashboard/media-ui";

export default async function AdminVideosPage({
  searchParams,
}: {
  searchParams: Promise<{ author?: string; lang?: string; new?: string }>;
}) {
  const actor = await requireDashboardFilter();
  if (actor.role !== "superadmin") redirect("/dashboard");
  if (!(await mediaReady())) return <MediaUnavailable />;

  const params = await searchParams;
  const [videos, list] = await Promise.all([
    getAdminVideos(),
    getAdminAuthorsList(),
  ]);
  const authors = list.map(({ profile, first, last, image, available }) => ({
    id: profile.id,
    active: profile.isActive && available,
    slug: profile.slug,
    name:
      profile.displayName ||
      [first, last].filter(Boolean).join(" ") ||
      profile.slug,
    photo: profile.photoUrl || image,
  }));
  const profiles = new Map(
    list.map(({ profile }) => [profile.id, profile.userId]),
  );
  return (
    <AdminVideosClient
      initialVideos={videos.map((video) => ({
        ...video,
        matchesOwner: video.authorProfileId
          ? profiles.get(video.authorProfileId) === video.authorId
          : !video.authorId,
      }))}
      authors={authors}
      lang={locale(params.lang)}
      selected={authors.find((a) => a.slug === params.author)?.id}
      startEditor={params.new === "1"}
    />
  );
}
