import type { ReactNode } from "react";
import type { PublicVideo } from "@/lib/public-authors";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Play, VideoOff } from "lucide-react";
import { translate, type Locale } from "@/lib/locale";
import { coverUrl, safeLink, thumbnail } from "@/lib/media";
import { WatchLink, ResumePosition } from "./navigation";
import { Artwork } from "./artwork";
import { lessonPath, pageUrl, profilePath, publicationDate } from "./catalogue";
import s from "./library.module.css";

export function Library({ lang, children }: { lang: Locale; children: ReactNode }) {
  return (
    <div lang={lang} dir={lang === "he" ? "rtl" : "ltr"} className={s.library}>
      <div className={s.container}>{children}</div>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className={s.empty} role="status"><VideoOff aria-hidden />{children}</div>;
}

export function Unavailable({ lang }: { lang: Locale }) {
  return (
    <EmptyState>
      <p>{translate(lang)(
        "Материалы временно недоступны. Попробуйте обновить страницу.",
        "The library is temporarily unavailable. Please reload the page.",
        "התכנים אינם זמינים כעת. נסו לרענן את הדף.",
      )}</p>
    </EmptyState>
  );
}

export function Byline({ lesson, lang }: { lesson: PublicVideo; lang: Locale }) {
  const { speaker, authorSlug, authorPhoto, publishedAt } = lesson;
  if (!speaker && !publishedAt) return null;
  return (
    <div className={s.byline}>
      {authorSlug && speaker ? (
        <Link prefetch={false} href={pageUrl(profilePath(authorSlug), lang)} className={s.author}>
          <span className={s.avatar}><Artwork portrait src={safeLink(authorPhoto)} /></span>
          <bdi>{speaker}</bdi>
        </Link>
      ) : speaker ? <bdi>{speaker}</bdi> : null}
      {publishedAt && (
        <time dateTime={publishedAt.toISOString()}>{publicationDate(lang, publishedAt)}</time>
      )}
    </div>
  );
}

export function LessonCard({
  lesson, lang, priority = false,
}: { lesson: PublicVideo; lang: Locale; priority?: boolean }) {
  return (
    <article className={s.card}>
      <WatchLink href={pageUrl(lessonPath(lesson.id), lang)}>
        <span className={s.cover}>
          <Artwork src={coverUrl(lesson.imageUrl)} fallback={thumbnail(lesson.youtubeId)} priority={priority} />
          <span className={s.play}><Play aria-hidden fill="currentColor" /></span>
        </span>
        <h2 className={s.title} title={lesson.title}><bdi>{lesson.title}</bdi></h2>
      </WatchLink>
      <Byline lesson={lesson} lang={lang} />
    </article>
  );
}

export function LessonGrid({ lessons, lang }: { lessons: PublicVideo[]; lang: Locale }) {
  return (
    <div className={s.grid}>
      <ResumePosition />
      {lessons.map((lesson, index) => (
        <LessonCard key={lesson.id} lesson={lesson} lang={lang} priority={index === 0} />
      ))}
    </div>
  );
}

export function Pagination({
  page, pages, lang, path = "/lessons", filters,
}: {
  page: number; pages: number; lang: Locale; path?: string; filters: Record<string, string>;
}) {
  if (pages <= 1) return null;
  const t = translate(lang);
  const href = (n: number) => pageUrl(path, lang, { ...filters, page: n > 1 ? String(n) : "" });
  return (
    <nav className={s.pager} aria-label={t("Страницы", "Pages", "עמודים")}>
      {page > 1 && (
        <Link rel="prev" href={href(page - 1)} className={s.button}>
          <ChevronLeft aria-hidden size={17} /> {t("Назад", "Back", "הקודם")}
        </Link>
      )}
      <span aria-current="page">{page} / {pages}</span>
      {page < pages && (
        <Link rel="next" href={href(page + 1)} className={s.button}>
          {t("Далее", "Next", "הבא")} <ChevronRight aria-hidden size={17} />
        </Link>
      )}
    </nav>
  );
}
