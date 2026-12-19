import { cache } from "react";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { news } from "@/lib/db/schema";
import { locale, translate } from "@/lib/locale";
import { publicAuthors, publicVideos } from "@/lib/public-authors";
import { readPublic } from "@/lib/public-content";
import { pageUrl, profilePath, param, type Query } from "@/components/lessons/catalogue";
import { Library, Unavailable } from "@/components/lessons/library";
import AuthorSidebar from "@/components/authors/AuthorSidebar";
import ContentTabs from "@/components/authors/ContentTabs";
import s from "@/components/lessons/library.module.css";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Query> };

const readProfile = cache(async (slug: string) => {
  const rows = await readPublic("author", () => publicAuthors(slug));
  if (rows && !rows.length) notFound();
  return rows?.[0];
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const profile = await readProfile((await params).slug);
  if (!profile) return { title: "Профиль недоступен", robots: { index: false } };
  const title = profile.displayName;
  const url = profilePath(profile.slug);
  const description = profile.shortBio?.slice(0, 180) || title;
  const images = profile.photoUrl ? [{ url: profile.photoUrl, alt: title }] : [];
  return {
    title, description, alternates: { canonical: url },
    openGraph: { type: "profile", title, description, siteName: "Menorah Center", url, images },
    twitter: { card: "summary", title, description, images },
  };
}

export default async function AuthorPage({ params, searchParams }: Props) {
  const query = await searchParams;
  const lang = locale(param(query.lang));
  const t = translate(lang);
  const { slug } = await params;
  const author = await readProfile(slug);
  if (!author) return <Library lang={lang}><Unavailable lang={lang} /></Library>;
  if (author.slug !== slug) {
    redirect(pageUrl(profilePath(author.slug), lang, {
      tab: param(query.tab), page: param(query.page),
    }));
  }

  const { userId, ...profile } = author;
  const [articles, videos] = await Promise.all([
    userId ? readPublic("author-articles", () => db.query.news.findMany({
      columns: { id: true, slug: true, title: true, imageUrl: true },
      where: and(eq(news.authorId, userId), eq(news.status, "published"), eq(news.isPublished, true)),
      orderBy: [desc(news.createdAt)],
    })) : [],
    readPublic("author-videos", async () =>
      (await publicVideos()).filter((lesson) => lesson.authorSlug === slug)),
  ]);

  return (
    <Library lang={lang}>
      <Link href={pageUrl("/lessons", lang)} className={s.back}>
        <ArrowLeft size={17} aria-hidden />{t("Все уроки", "All lessons", "כל השיעורים")}
      </Link>
      <AuthorSidebar profile={profile} lang={lang} />
      <ContentTabs lang={lang} slug={slug} articles={articles} videos={videos} query={query} />
    </Library>
  );
}
