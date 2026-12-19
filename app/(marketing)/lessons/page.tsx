import type { Metadata } from "next";
import { locale, translate } from "@/lib/locale";
import { publicVideos } from "@/lib/public-authors";
import { readPublic } from "@/lib/public-content";
import { filterLessons, param, type Query } from "@/components/lessons/catalogue";
import { Library, LessonGrid, EmptyState, Unavailable, Pagination } from "@/components/lessons/library";
import LessonsClient from "@/components/lessons/lessons-client";
import s from "@/components/lessons/library.module.css";

export const dynamic = "force-dynamic";
const title = "Уроки";
const description = "Уроки, лекции и вебинары Menorah Center о Торе, хасидуте и еврейской жизни.";

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: "/lessons" },
  openGraph: { title, description, url: "/lessons", type: "website", siteName: "Menorah Center" },
};

export default async function LessonsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const lang = locale(param(query.lang));
  const t = translate(lang);
  const videos = await readPublic("lessons", () => publicVideos());
  if (!videos?.length) {
    return (
      <Library lang={lang}>
        <h1 className={s.heading}>{t("Уроки", "Lessons", "שיעורים")}</h1>
        {videos ? (
          <EmptyState>
            <h2>{t("Здесь пока нет уроков", "No lessons yet", "אין עדיין שיעורים")}</h2>
            <p>{t("Новые уроки появятся здесь после публикации.",
              "New lessons will appear here once published.", "השיעורים יופיעו כאן לאחר הפרסום.")}</p>
          </EmptyState>
        ) : <Unavailable lang={lang} />}
      </Library>
    );
  }
  const { filters, topics, authors, total, items, page, pages } = filterLessons(videos, query, lang);
  return (
    <Library lang={lang}>
      <LessonsClient lang={lang} topics={topics} authors={authors} filters={filters} total={total}>
        <LessonGrid lessons={items} lang={lang} />
        <Pagination page={page} pages={pages} lang={lang} filters={filters} />
      </LessonsClient>
    </Library>
  );
}
