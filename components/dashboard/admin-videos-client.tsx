"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Pencil, Plus, RefreshCw, Send } from "lucide-react";
import type { getAdminVideos } from "@/actions/video";
import { youtubeId } from "@/lib/media";
import { translate, type Locale } from "@/lib/locale";
import {
  Avatar,
  LibrarySearch,
  LessonCover,
  box,
  panel,
  primary,
  secondary,
  muted,
  root,
  useMediaAction,
} from "./media-ui";
import LessonEditor from "./lesson-editor";

export type VideoRow = Awaited<ReturnType<typeof getAdminVideos>>[number] & {
  matchesOwner: boolean;
};
export type Lecturer = {
  id: string;
  name: string;
  active: boolean;
  slug: string;
  photo: string | null;
};

function NotificationStats({ video, lang }: { video: VideoRow; lang: Locale }) {
  const t = translate(lang);
  const p = video.stats;
  const labels: Record<string, string> = {
    none: t("Не отправлялось", "Not sent", "לא נשלח"),
    queued: t("В очереди", "Queued", "בתור"),
    sending: t("Отправляется", "Sending", "בשליחה"),
    done: t("Завершено", "Completed", "הושלם"),
    partial: t("Частично завершено", "Partially completed", "הושלם חלקית"),
    error: t("Ошибка", "Error", "שגיאה"),
  };
  return (
    <div className={muted + " text-xs"}>
      <div className="flex items-center gap-1.5">
        <Send size={13} className="shrink-0" />
        <span>
          Telegram · {labels[video.notification]}
          {p && p.count > 0 ? " · " + p.delivered + "/" + p.count : ""}
        </span>
      </div>
      {p && (
        <details className="mt-2">
          <summary className="cursor-pointer font-semibold">
            {t("Статистика уведомлений", "Delivery details", "פרטי משלוח")}
          </summary>
          <dl className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1 mt-2 tabular-nums">
            <dt>{t("Получатели", "Recipients", "נמענים")}</dt>
            <dd>{p.count}</dd>
            <dt>{labels.queued}</dt>
            <dd>{p.queued}</dd>
            <dt>{labels.sending}</dt>
            <dd>{p.sending}</dd>
            <dt>{t("Доставлено", "Delivered", "נמסר")}</dt>
            <dd>{p.delivered}</dd>
            <dt>{t("Пропущено", "Skipped", "דולג")}</dt>
            <dd>{p.skipped}</dd>
            <dt>{t("Ошибки", "Failed", "שגיאות")}</dt>
            <dd>{p.failed}</dd>
            <dt>{t("Результат неизвестен", "Unknown", "לא ידוע")}</dt>
            <dd>{p.unknown}</dd>
          </dl>
        </details>
      )}
    </div>
  );
}

function LessonCard({
  video,
  author,
  lang,
  edit,
}: {
  video: VideoRow;
  author?: Lecturer;
  lang: Locale;
  edit: () => void;
}) {
  const t = translate(lang);
  const key = youtubeId(video.link);
  const published = video.status === "published" && video.isPublished;
  const visible =
    !!key &&
    published &&
    video.matchesOwner &&
    (!video.youtubeId || key === video.youtubeId) &&
    (author?.active || (!video.authorProfileId && !video.authorId));
  const status = visible
    ? t("Опубликовано", "Published", "פורסם")
    : published
      ? t("Скрыто", "Hidden", "מוסתר")
      : video.status === "pending"
        ? t("На проверке", "In review", "בבדיקה")
        : video.status === "rejected"
          ? t("Отклонено", "Rejected", "נדחה")
          : t("Черновик", "Draft", "טיוטה");
  const title = (
    <>
      <LessonCover id={key} src={video.imageUrl} />
      <div className="px-4 pt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span
            className={
              "rounded-md px-2 py-1 font-semibold " +
              (visible
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300")
            }
          >
            {status}
          </span>
          <time
            className="text-neutral-600 dark:text-neutral-400"
            dateTime={new Date(video.createdAt).toISOString()}
          >
            {new Intl.DateTimeFormat(lang, {
              timeZone: "Asia/Jerusalem",
              dateStyle: "medium",
            }).format(new Date(video.createdAt))}
          </time>
        </div>
        <h2 className="font-bold leading-snug line-clamp-2">{video.title}</h2>
      </div>
    </>
  );
  return (
    <article className={panel + " flex flex-col overflow-hidden"}>
      {visible ? (
        <Link
          href={"/lessons/" + video.id}
          className="hover:underline focus-visible:outline-offset-[-2px]"
        >
          {title}
        </Link>
      ) : (
        title
      )}
      <div className="p-4 flex flex-col flex-1 gap-3">
        <div className="flex items-center gap-2">
          <Avatar name={author?.name || ""} src={author?.photo} size={26} />
          <p className={muted + " truncate"}>
            {author?.name || t("Автор не указан", "No author", "ללא מחבר")}
          </p>
        </div>
        <NotificationStats video={video} lang={lang} />
        <div className="flex items-center flex-wrap justify-between gap-2 mt-auto pt-2">
          <button className={secondary} onClick={edit}>
            <Pencil size={15} />
            {t("Изменить", "Edit", "עריכה")}
          </button>
          {visible && (
            <Link
              className="inline-flex items-center py-2.5 text-sm font-semibold gap-1 hover:underline"
              href={"/lessons/" + video.id}
            >
              {t("На сайте", "View", "צפייה")} <ArrowUpRight size={15} />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

export default function AdminVideosClient({
  initialVideos,
  authors,
  lang,
  selected,
  startEditor,
}: {
  initialVideos: VideoRow[];
  authors: Lecturer[];
  lang: Locale;
  selected?: string;
  startEditor: boolean;
}) {
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const action = useMediaAction(lang);
  const { t, status, clear } = action;
  const [author, setAuthor] = useState(selected || "");
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState("");
  const [editing, setEditing] = useState<{
    row: VideoRow | null;
    profileId: string;
  } | null>(startEditor ? { row: null, profileId: selected || "" } : null);
  const byId = new Map(authors.map((a) => [a.id, a]));
  const list = initialVideos
    .filter(
      (v) =>
        (!author || v.authorProfileId === author) &&
        [
          v.title,
          v.category,
          byId.get(v.authorProfileId || "")?.name,
          v.link,
        ].some((part) =>
          part?.toLowerCase().includes(query.trim().toLowerCase()),
        ),
    )
    .sort((a, b) => Number(b.id === recent) - Number(a.id === recent));

  const open = (
    row: VideoRow | null,
    profileId = row?.authorProfileId || author,
  ) => {
    clear();
    setEditing({ row, profileId });
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  return (
    <section className={root} lang={lang} dir={lang === "he" ? "rtl" : "ltr"}>
      {editing ? (
        <LessonEditor
          key={editing.row?.id ?? "new"}
          row={editing.row}
          selected={editing.profileId}
          authors={authors}
          videos={initialVideos}
          lang={lang}
          action={action}
          edit={open}
          close={(savedId, lecturer) => {
            if (savedId === undefined) clear();
            else {
              setRecent(savedId);
              setQuery("");
            }
            setEditing(null);
            const next = author && lecturer ? lecturer : author;
            setAuthor(next);
            const params = new URLSearchParams({ lang });
            const slug = byId.get(next)?.slug;
            if (slug) params.set("author", slug);
            // The unfiltered select uses "", while the server sends undefined.
            // A redundant replace competes with the save refresh and resets feedback.
            if (startEditor || next !== (selected ?? ""))
              router.replace("/dashboard/videos?" + params, { scroll: false });
            window.scrollTo({ top: 0, behavior: "instant" });
          }}
        />
      ) : (
        <>
          <header className="flex flex-wrap gap-3 justify-between items-center">
            <h1 className="font-black tracking-tight text-3xl">
              {t("Уроки", "Lessons", "שיעורים")}{" "}
              <span className={muted}>· {list.length}</span>
            </h1>
            <div className="flex flex-wrap gap-2">
              <button
                className={secondary}
                disabled={refreshing}
                onClick={() => refresh(() => router.refresh())}
              >
                <RefreshCw
                  className={refreshing ? "motion-safe:animate-spin" : ""}
                  size={15}
                />{" "}
                {t("Обновить статусы", "Refresh status", "רענון מצב")}
              </button>
              <button className={primary} onClick={() => open(null)}>
                <Plus size={18} />
                {t("Добавить урок", "Add lesson", "הוספת שיעור")}
              </button>
            </div>
          </header>
          {status}
          <div className="flex flex-col sm:flex-row gap-3">
            <LibrarySearch
              title={t(
                "Поиск урока или автора",
                "Find lessons or authors",
                "חיפוש שיעור או מחבר",
              )}
              value={query}
              onChange={setQuery}
            />
            <select
              className={box + " sm:w-64"}
              aria-label={t(
                "Фильтр по автору",
                "Filter by author",
                "סינון לפי מחבר",
              )}
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
            >
              <option value="">
                {t("Все авторы", "All authors", "כל המחברים")}
              </option>
              {authors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          {!list.length && (
            <div className={panel + " p-8 text-center space-y-3"}>
              <p className={muted}>
                {t("Уроков пока нет", "No lessons", "אין שיעורים")}
              </p>
              {(query || author) && (
                <button
                  className={secondary}
                  onClick={() => {
                    setAuthor("");
                    setQuery("");
                  }}
                >
                  {t("Сбросить фильтры", "Clear filters", "איפוס מסננים")}
                </button>
              )}
            </div>
          )}
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {list.map((video) => (
              <LessonCard
                key={video.id}
                video={video}
                author={byId.get(video.authorProfileId || "")}
                lang={lang}
                edit={() => open(video)}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
