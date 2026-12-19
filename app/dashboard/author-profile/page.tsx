import { requireDashboardFilter } from "@/lib/community/server";
import { isStaff } from "@/lib/community/policy";
import { mediaReady } from "@/lib/media-write";
import { Avatar, MediaUnavailable } from "@/components/dashboard/media-ui";
import { db } from "@/lib/db";
import { authorProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { createProfile } from "@/actions/authors.actions";
import { getAuthorContent } from "@/actions/moderation.actions";
import AuthorProfileForm from "@/components/dashboard/AuthorProfileForm";
import AuthorContentList from "@/components/dashboard/AuthorContentList";
import { Newspaper, Video, AlertCircle, Lock } from "lucide-react";
import Link from "next/link";

export default async function AuthorCabinetPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const actor = await requireDashboardFilter();
  if (actor.role !== "author" && !isStaff(actor)) redirect("/dashboard");
  if (!(await mediaReady())) return <MediaUnavailable />;
  const { id: userId } = actor;
  const { tab } = await searchParams;
  const urlTab = tab === "articles" || tab === "videos" ? tab : "profile";
  const profile = await db.query.authorProfiles.findFirst({
    where: eq(authorProfiles.userId, userId),
  });

  async function provisionSpeaker() {
    "use server";
    await createProfile(userId);
    redirect("/dashboard/author-profile");
  }

  if (!profile) {
    if (actor.role !== "author") {
      return (
        <div className="space-y-4 text-neutral-950 dark:text-neutral-100">
          <h1 className="font-bold text-xl">
            Личного профиля лектора пока нет
          </h1>
          {actor.role === "superadmin" && (
            <Link href="/dashboard/authors" className="inline-block underline">
              Перейти к управлению авторами
            </Link>
          )}
        </div>
      );
    }

    return (
      <form
        action={provisionSpeaker}
        className="space-y-4 text-neutral-950 dark:text-neutral-100"
      >
        <h1 className="font-bold text-xl">Кабинет спикера</h1>
        <button className="rounded-xl bg-[#FFB800] px-5 py-3 font-bold text-black">
          Создать свой профиль лектора
        </button>
      </form>
    );
  }

  // === ПРОВЕРКА ЗАПОЛНЕННОСТИ ПРОФИЛЯ ===
  const isProfileComplete = Boolean(
    profile.shortBio && profile.shortBio.trim().length > 0,
  );

  // Если профиль не заполнен, принудительно блокируем пользователя на вкладке "profile"
  const currentTab = isProfileComplete ? urlTab : "profile";

  // Получаем контент только если профиль заполнен
  const { articles, videos } = isProfileComplete
    ? await getAuthorContent(userId)
    : { articles: [], videos: [] };

  return (
    <div className="max-w-5xl mx-auto w-full sm:p-6 text-neutral-950 dark:text-neutral-100">
      {/* 🔴 ПРЕДУПРЕЖДЕНИЕ, ЕСЛИ ПРОФИЛЬ НЕ ЗАПОЛНЕН */}
      {!isProfileComplete && (
        <div className="mb-6 p-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-900/50 rounded-2xl flex items-start gap-3">
          <AlertCircle className="text-amber-600 mt-0.5" size={20} />
          <div>
            <h3 className="font-bold text-amber-800 dark:text-amber-500">
              Заполните профиль спикера
            </h3>
            <p className="text-sm text-amber-700 dark:text-amber-400 mt-1">
              Чтобы получить возможность публиковать статьи и видео, вам
              необходимо добавить короткую биографию.
            </p>
          </div>
        </div>
      )}

      <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar
            src={profile.photoUrl || actor.imageUrl}
            name={profile.displayName || actor.firstName || ""}
          />
          <h1 className="text-2xl sm:text-3xl font-black">Кабинет спикера</h1>
        </div>

        {/* НАВИГАЦИЯ ПО ВКЛАДКАМ */}
        <div className="flex flex-wrap bg-neutral-100 dark:bg-neutral-900 p-1 rounded-xl">
          <Link
            href="?tab=profile"
            className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${
              currentTab === "profile"
                ? "bg-white dark:bg-neutral-800 shadow-sm text-amber-500"
                : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
            }`}
          >
            Мой Профиль
          </Link>

          {isProfileComplete ? (
            <>
              <Link
                href="?tab=articles"
                className={`px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${
                  currentTab === "articles"
                    ? "bg-white dark:bg-neutral-800 shadow-sm text-amber-500"
                    : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                }`}
              >
                <Newspaper size={16} /> Мои Статьи
              </Link>
              <Link
                href="?tab=videos"
                className={`px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${
                  currentTab === "videos"
                    ? "bg-white dark:bg-neutral-800 shadow-sm text-amber-500"
                    : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                }`}
              >
                <Video size={16} /> Мои Видео
              </Link>
            </>
          ) : (
            <>
              {/* ЗАБЛОКИРОВАННЫЕ ВКЛАДКИ */}
              <div
                className="px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 text-neutral-400 cursor-not-allowed opacity-60"
                title="Сначала заполните профиль"
              >
                <Lock size={14} /> Мои Статьи
              </div>
              <div
                className="px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 text-neutral-400 cursor-not-allowed opacity-60"
                title="Сначала заполните профиль"
              >
                <Lock size={14} /> Мои Видео
              </div>
            </>
          )}
        </div>
      </div>

      {/* КОНТЕНТ ВКЛАДОК */}
      {currentTab === "profile" && <AuthorProfileForm initialData={profile} />}
      {currentTab === "articles" && (
        <AuthorContentList items={articles} type="news" />
      )}
      {currentTab === "videos" && (
        <AuthorContentList
          key={profile.id}
          items={videos}
          type="video"
          speaker={profile.displayName || [actor.firstName, actor.lastName].filter(Boolean).join(" ") || profile.slug}
          allowLessons={profile.isActive && (actor.role === "author" || actor.role === "superadmin")}
        />
      )}
    </div>
  );
}
