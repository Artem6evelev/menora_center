import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListVideo } from "lucide-react";
import { locale, translate } from "@/lib/locale";
import { thumbnail, watchUrl } from "@/lib/media";
import { publicVideos } from "@/lib/public-authors";
import { readPublic } from "@/lib/public-content";
import { embedUrl, lessonPath, param, upNext, type Query } from "@/components/lessons/catalogue";
import { Byline, LessonCard, Library, Unavailable } from "@/components/lessons/library";
import { BackToLessons } from "@/components/lessons/navigation";
import { Player, Description, Actions } from "@/components/lessons/player";
import s from "@/components/lessons/library.module.css";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Query> };
export const dynamic = "force-dynamic";

// Metadata and the page must see the same publication decision for this request.
const absoluteCover = (src: string) => new URL(src, process.env.NEXT_PUBLIC_APP_URL || "https://menorah-rishon.com").href;
const readLesson = cache(async (id: string) => {
  const rows = await readPublic("lesson", () => publicVideos(id));
  if (rows && !rows.length) notFound();
  return rows?.[0];
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lesson = await readLesson((await params).id);
  if (!lesson) return { title: "Урок недоступен", robots: { index: false } };
  const title = lesson.title;
  const description = lesson.description?.slice(0, 180) || lesson.speaker || title;
  const url = lessonPath(lesson.id);
  const images = [{ url: absoluteCover(lesson.imageUrl), alt: title }];
  return {
    title, description, alternates: { canonical: url },
    openGraph: { title, description, type: "video.other", url, siteName: "Menorah Center", images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function LessonPage({ params, searchParams }: Props) {
  const lang = locale(param((await searchParams).lang));
  const t = translate(lang);
  const lesson = await readLesson((await params).id);
  if (!lesson) return <Library lang={lang}><Unavailable lang={lang} /></Library>;
  const all = await readPublic("next-lessons", () => publicVideos());
  const next = all && upNext(all, lesson);
  const path = lessonPath(lesson.id);
  const video = lesson.publishedAt && {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: lesson.title,
    description: lesson.description || undefined,
    author: lesson.speaker ? { "@type": "Person", name: lesson.speaker } : undefined,
    thumbnailUrl: absoluteCover(lesson.imageUrl),
    uploadDate: lesson.publishedAt.toISOString(),
    embedUrl: embedUrl(lesson.youtubeId),
    url: new URL(path, process.env.NEXT_PUBLIC_APP_URL || "https://menorah-rishon.com").href,
  };

  return (
    <Library lang={lang}>
      {video && <script type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(video).replace(/</g, "\\u003c") }} />}
      <BackToLessons lang={lang} />
      <div className={next?.length ? s.watchLayout : s.solo}>
        <article className={s.detail}>
          <Player key={lesson.youtubeId} lang={lang} id={lesson.youtubeId} title={lesson.title}
            image={lesson.imageUrl} fallback={thumbnail(lesson.youtubeId)} />
          <h1><bdi>{lesson.title}</bdi></h1>
          <div className={s.info}>
            <Byline lesson={lesson} lang={lang} />
            {lesson.category && <span className={s.category}>{lesson.category}</span>}
          </div>
          <Actions key={path} lang={lang} title={lesson.title} path={path} youtube={watchUrl(lesson.youtubeId)} />
          {lesson.description && <Description key={lesson.id} text={lesson.description} lang={lang} />}
        </article>
        {next?.length ? (
          <aside className={s.queue}>
            <h2><ListVideo size={21} aria-hidden />{t("Смотреть дальше", "Up next", "השיעור הבא")}</h2>
            {next.map((item) => <LessonCard key={item.id} lesson={item} lang={lang} />)}
          </aside>
        ) : !next && <Unavailable lang={lang} />}
      </div>
    </Library>
  );
}
