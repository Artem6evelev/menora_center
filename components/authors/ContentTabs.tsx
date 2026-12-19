import Link from "next/link";
import { BookOpen, ListVideo } from "lucide-react";
import { translate, type Locale } from "@/lib/locale";
import { safeLink } from "@/lib/media";
import type { PublicVideo } from "@/lib/public-authors";
import { paginate, pageUrl, profilePath, type Query } from "@/components/lessons/catalogue";
import { EmptyState, LessonGrid, Pagination, Unavailable } from "@/components/lessons/library";
import { Artwork } from "@/components/lessons/artwork";
import s from "@/components/lessons/library.module.css";

type Article = { id: string; title: string; slug: string; imageUrl: string | null };
type Props = {
  lang: Locale;
  query: Query;
  slug: string;
  articles?: Article[];
  videos?: PublicVideo[];
};

export default function ContentTabs({ lang, query, slug, articles, videos }: Props) {
  const t = translate(lang);
  const path = profilePath(slug);
  const showArticles = articles?.length && (query.tab === "articles" || (!videos?.length && query.tab !== "videos"));
  const tab = showArticles ? "articles" : "videos";
  const lessons = paginate(videos ?? [], query.page);
  const posts = paginate(articles ?? [], query.page);
  const { page, pages } = showArticles ? posts : lessons;
  const lessonsLabel = t("Уроки", "Lessons", "שיעורים");
  const articlesLabel = t("Статьи", "Articles", "מאמרים");

  return (
    <>
      <nav className={s.tabs} aria-label={t("Материалы автора", "Author’s work", "תכני המרצה")}>
        <Link href={pageUrl(path, lang, { tab: "videos" })} scroll={false}
          aria-current={tab === "videos" ? "page" : undefined}>
          <ListVideo size={20} aria-hidden />{lessonsLabel}
          {videos && <span>{videos.length}</span>}
        </Link>
        {articles?.length ? (
          <Link href={pageUrl(path, lang, { tab: "articles" })} scroll={false}
            aria-current={tab === "articles" ? "page" : undefined}>
            <BookOpen size={18} aria-hidden />{articlesLabel}<span>{articles.length}</span>
          </Link>
        ) : null}
      </nav>
      {(!articles || !videos) && <Unavailable lang={lang} />}
      {showArticles ? (
        <div className={s.grid}>
          {posts.items.map((post) => (
            <article key={post.id} className={s.card}>
              <Link href={"/news/" + encodeURIComponent(post.slug)} className={s.watch}>
                <span className={s.cover}>
                  {post.imageUrl && (/^\/(?![\\/])/.test(post.imageUrl) || safeLink(post.imageUrl))
                    ? <Artwork src={post.imageUrl} />
                    : <span className={s.placeholder}><BookOpen aria-hidden /></span>}
                </span>
                <h2 className={s.title}><bdi>{post.title}</bdi></h2>
              </Link>
            </article>
          ))}
        </div>
      ) : videos?.length ? <LessonGrid lessons={lessons.items} lang={lang} /> : videos && (
        <EmptyState>
          <h2>{t("У автора пока нет уроков", "No lessons by this author yet", "למרצה זה אין עדיין שיעורים")}</h2>
          <Link href={pageUrl("/lessons", lang)} className={s.primary}>
            {t("Все уроки", "All lessons", "כל השיעורים")}
          </Link>
        </EmptyState>
      )}
      <Pagination lang={lang} path={path} page={page} pages={pages} filters={{ tab }} />
    </>
  );
}
