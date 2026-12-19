"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Play, Trash2 } from "lucide-react";
import { deleteVideo } from "@/actions/video";
import { youtubeId, watchUrl } from "@/lib/media";
import LessonCoverField, {
  savedCover,
  useCoverPreview,
  type CoverChange,
} from "@/components/lessons/cover-editor/LessonCoverField";
import { saveLesson } from "@/components/lessons/cover-editor/save-lesson";
import { translate, type Locale } from "@/lib/locale";
import type { Lecturer, VideoRow } from "./admin-videos-client";
import {
  Avatar,
  LibrarySearch,
  LessonCover,
  TelegramPreview,
  box,
  panel,
  primary,
  secondary,
  danger,
  muted,
  label,
  editor,
  footer,
  type useMediaAction,
} from "./media-ui";

function ExistingLesson({
  videos,
  lang,
  onSelect,
}: {
  videos: VideoRow[];
  lang: Locale;
  onSelect: (row: VideoRow) => void;
}) {
  const [query, setQuery] = useState("");
  const t = translate(lang);
  const list = videos.filter((v) =>
    [v.title, v.link].some((s) =>
      s.toLowerCase().includes(query.toLowerCase().trim()),
    ),
  );
  return (
    <details className={panel + " px-4 sm:px-6"}>
      <summary className="py-4 cursor-pointer text-sm font-bold">
        {t(
          "Привязать существующий урок",
          "Link an existing lesson",
          "קישור שיעור קיים",
        )}
      </summary>
      <div className="pb-4 space-y-2">
        <LibrarySearch
          value={query}
          onChange={setQuery}
          title={t("Название или ссылка", "Title or link", "שם או קישור")}
        />
        <div className="max-h-52 overflow-auto">
          {!list.length && (
            <p className={muted}>
              {t("Ничего не найдено", "No results", "לא נמצאו תוצאות")}
            </p>
          )}
          {list.map((item) => (
            <button
              type="button"
              key={item.id}
              onClick={() => onSelect(item)}
              className="text-start flex items-center gap-3 w-full text-sm py-2 hover:underline"
            >
              <span className="w-16 rounded-md overflow-hidden shrink-0">
                <LessonCover id={youtubeId(item.link)} src={item.imageUrl} />
              </span>
              <span>{item.title}</span>
            </button>
          ))}
        </div>
      </div>
    </details>
  );
}

export default function LessonEditor({
  row,
  lang,
  authors,
  selected,
  videos,
  action,
  edit,
  close,
}: {
  row: VideoRow | null;
  lang: Locale;
  authors: Lecturer[];
  selected: string;
  videos: VideoRow[];
  action: ReturnType<typeof useMediaAction>;
  edit: (row: VideoRow, profile: string) => void;
  close: (savedId?: string, lecturer?: string) => void;
}) {
  const { t, run, busy, status } = action;
  const [profileId, setProfile] = useState(selected);
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState(row?.title || "");
  const [link, setLink] = useState(row?.link || "");
  const [category, setCategory] = useState(row?.category || "");
  const [cover, setCover] = useState<CoverChange>(undefined);
  const savedUrl = savedCover(row?.imageUrl);
  const image = useCoverPreview(cover, savedUrl);
  const [uploading, setUploading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const selectedAuthor = authors.find((a) => a.id === profileId);
  const matches = authors.filter((a) =>
    (a.name + " " + a.slug).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const key = youtubeId(link);
  const duplicate =
    key && videos.find((v) => v.id !== row?.id && youtubeId(v.link) === key);
  const published = row?.status === "published" && !!row.isPublished;
  const canDelete =
    row &&
    !row.firstPublishedAt &&
    !row.stats &&
    !row.isPublished &&
    ["draft", "rejected"].includes(row.status);
  const disabled = busy || uploading;
  const invalid = !!duplicate || !key || !selectedAuthor || !title.trim();
  const switchProfile = (id: string) => {
    if (profileId === id) return;
    setProfile(id);
    setCover(undefined);
    setPlaying(false);
  };
  const keepStatus = published || row?.status === "pending" || row?.status === "rejected";
  const pickExisting = (item: VideoRow) => {
    if (
      !title.trim() ||
      confirm(
        t(
          "Заменить введённые данные выбранным уроком?",
          "Replace the form with this lesson?",
          "להחליף את נתוני הטופס?",
        ),
      )
    )
      edit(item, profileId || item.authorProfileId || "");
  };

  return (
    <form
      className="space-y-5"
      onKeyDown={(e) => {
        // Enter in the author search must not submit or unpublish a lesson.
        if (e.key === "Enter" && e.target instanceof HTMLInputElement)
          e.preventDefault();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (invalid || disabled) return;
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        if (!(submitter instanceof HTMLButtonElement) || !submitter.value)
          return;
        const publish = submitter.value === "publish";
        if (publish && !selectedAuthor?.active) return;
        if (
          published &&
          submitter.value === "draft" &&
          !confirm(
            t(
              "Снять урок с публикации?",
              "Unpublish this lesson?",
              "להסיר את השיעור?",
            ),
          )
        )
          return;
        const form = event.currentTarget;
        void run(
          () => saveLesson(form, {
            scope: "admin",
            lesson: row,
            change: cover,
            profile: profileId,
            lang,
            intent: publish ? "publish" : submitter.value === "keep" ? "keep" : "draft",
          }),
          (result) => close(result.success ? result.id : "", profileId),
        );
      }}
    >
      <header className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={disabled}
          className={secondary}
          onClick={() => close()}
        >
          <ArrowLeft size={16} className="rtl:rotate-180" />{" "}
          {t("Уроки", "Lessons", "שיעורים")}
        </button>
        <h1 className="text-2xl font-black tracking-tight">
          {row
            ? t("Изменить урок", "Edit lesson", "עריכת שיעור")
            : t("Новый урок", "New lesson", "שיעור חדש")}
        </h1>
      </header>
      <div className={editor}>
        <fieldset disabled={disabled} className="min-w-0 space-y-4">
          <div className={panel + " p-4 sm:p-6 space-y-4"}>
            <div className={label}>
              <label htmlFor="lesson-author">
                {t("Автор", "Author", "מחבר")}
              </label>
              <LibrarySearch
                title={t("Найти автора", "Find author", "חיפוש מחבר")}
                value={search}
                onChange={(value) => {
                  setSearch(value);
                  if (value.trim()) switchProfile("");
                }}
              />
              <div className="flex items-center gap-2">
                <Avatar
                  name={selectedAuthor?.name || ""}
                  src={selectedAuthor?.photo}
                  size={40}
                />
                <select
                  className={box}
                  name="authorProfileId"
                  required
                  id="lesson-author"
                  value={profileId}
                  onChange={(e) => {
                    switchProfile(e.target.value);
                    setSearch("");
                  }}
                >
                  <option value="">
                    {matches.length
                      ? t("Выберите автора", "Choose author", "בחירת מחבר")
                      : t(
                          "Авторы не найдены",
                          "No authors found",
                          "לא נמצאו מחברים",
                        )}
                  </option>
                  {matches.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                      {authors.some(
                        (other) => other.id !== a.id && other.name === a.name,
                      )
                        ? " · " + a.slug
                        : ""}
                      {a.active ? "" : t(" (скрыт)", " (hidden)", " (מוסתר)")}
                    </option>
                  ))}
                </select>
              </div>
              {!authors.length && (
                <Link
                  href={"/dashboard/authors?lang=" + lang}
                  className="inline-flex py-2 underline"
                >
                  {t("Создать автора", "Create author", "יצירת מחבר")}
                </Link>
              )}
              {selectedAuthor && !selectedAuthor.active && (
                <p className={muted}>
                  {t(
                    "Автор скрыт. Чтобы опубликовать урок, сначала откройте профиль на сайте.",
                    "Make this author visible before publishing.",
                    "יש להציג את המחבר לפני הפרסום.",
                  )}
                </p>
              )}
              {row &&
                selectedAuthor &&
                row.authorProfileId !== selectedAuthor.id && (
                  <p className="text-amber-800 dark:text-amber-300">
                    {t(
                      "После сохранения у урока изменится автор.",
                      "Saving changes the lesson’s author.",
                      "שמירה תשנה את המחבר.",
                    )}
                  </p>
                )}
            </div>
            <label className={label}>
              <span>
                {t("Ссылка на YouTube", "YouTube URL", "קישור ליוטיוב")}
              </span>
              <input
                type="url"
                required
                dir="ltr"
                name="link"
                placeholder="https://youtu.be/…"
                maxLength={2048}
                className={box}
                value={link}
                readOnly={!!row?.firstPublishedAt && !!youtubeId(row.link)}
                onChange={(e) => {
                  setPlaying(false);
                  setLink(e.target.value);
                }}
              />
              {row?.firstPublishedAt && (
                <span className={muted + " block font-normal"}>
                  {t(
                    "После публикации видео можно заменить только в новом уроке.",
                    "To use a different video, create a new lesson.",
                    "החלפת סרטון מחייבת שיעור חדש.",
                  )}
                </span>
              )}
            </label>
            {link && !key && (
              <p
                role="alert"
                className="text-sm text-red-700 dark:text-red-300"
              >
                {t(
                  "Проверьте ссылку YouTube. Вставьте полный адрес HTTPS.",
                  "Enter a complete YouTube HTTPS link.",
                  "הזינו קישור HTTPS מלא ליוטיוב.",
                )}
              </p>
            )}
            {duplicate && (
              <div role="alert" className="space-y-2 text-sm">
                <p>
                  {t(
                    "Такое видео уже есть",
                    "Video already exists",
                    "הסרטון כבר קיים",
                  )}{" "}
                  · {duplicate.title}
                </p>
                {!row && (
                  <button
                    className={secondary}
                    type="button"
                    onClick={() => pickExisting(duplicate)}
                  >
                    {t("Открыть урок", "Open lesson", "פתיחת שיעור")}
                  </button>
                )}
              </div>
            )}
          </div>
          {!row && videos.length > 0 && (
            <ExistingLesson
              videos={videos}
              lang={lang}
              onSelect={pickExisting}
            />
          )}
          <div className={panel + " p-4 sm:p-6 space-y-4"}>
            <label className={label}>
              <span>{t("Название", "Title", "כותרת")}</span>
              <input
                required
                className={box}
                dir="auto"
                maxLength={200}
                name="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className={label}>
              <span>{t("Описание", "Description", "תיאור")}</span>
              <textarea
                name="description"
                dir="auto"
                rows={4}
                className={box}
                maxLength={5000}
                defaultValue={row?.description || ""}
              />
            </label>
            <label className={label}>
              <span>{t("Категория", "Category", "קטגוריה")}</span>
              <input
                name="category"
                list="lesson-categories"
                dir="auto"
                className={box}
                maxLength={255}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
              <datalist id="lesson-categories">
                {Array.from(new Set(videos.map((v) => v.category))).map(
                  (category) =>
                    category && <option key={category} value={category} />,
                )}
              </datalist>
            </label>
            <LessonCoverField
              key={profileId}
              lang={lang}
              title={title}
              topic={category}
              author={selectedAuthor?.name}
              savedUrl={savedUrl}
              disabled={disabled}
              value={cover}
              onChange={(next) => {
                setPlaying(false);
                setCover(next);
              }}
              onReading={setUploading}
            />
          </div>
        </fieldset>
        <aside className="min-w-0 xl:sticky xl:top-24 space-y-3">
          <div className={panel + " p-4 space-y-3"}>
            <h2 className={muted + " font-bold"}>
              {t("Предпросмотр", "Preview", "תצוגה מקדימה")}
            </h2>
            {playing && key ? (
              <iframe
                src={"https://www.youtube-nocookie.com/embed/" + key}
                title={title || "YouTube"}
                allowFullScreen
                className="w-full rounded-xl aspect-video border-0"
                referrerPolicy="strict-origin-when-cross-origin"
              />
            ) : (
              <button
                type="button"
                className="w-full block rounded-xl overflow-hidden relative"
                disabled={!key}
                onClick={() => setPlaying(true)}
                aria-label={t("Открыть плеер", "Open player", "פתיחת הנגן")}
              >
                <LessonCover src={image} id={key} />
                {key && (
                  <span className="absolute inset-0 m-auto size-12 bg-black/70 rounded-full flex items-center justify-center text-white">
                    <Play size={20} fill="currentColor" />
                  </span>
                )}
              </button>
            )}
            {title && (
              <p className="font-bold leading-snug line-clamp-2" dir="auto">
                {title}
              </p>
            )}
            {selectedAuthor && <p className={muted}>{selectedAuthor.name}</p>}
            {key && (
              <a
                className="flex w-fit py-1 gap-1 font-bold text-sm items-center hover:underline"
                href={watchUrl(key)}
                target="_blank"
                rel="noreferrer"
              >
                {t("Открыть на YouTube", "Watch on YouTube", "צפייה ביוטיוב")}{" "}
                <ArrowUpRight size={15} />
              </a>
            )}
          </div>
          <div className={panel + " p-4 pt-1"}>
            <TelegramPreview
              title={title}
              author={selectedAuthor?.name || ""}
              lang={lang}
            />
            <p className={muted + " mt-1"}>
              {row?.firstPublishedAt || published
                ? t(
                    "Урок уже публиковался. Повторной рассылки не будет.",
                    "Already published. No repeat notification.",
                    "השיעור כבר פורסם. לא תישלח הודעה נוספת.",
                  )
                : t(
                    "При первой публикации уведомления ставятся в очередь только для подписчиков новых видео.",
                    "First publication queues a message for users who opted in.",
                    "בפרסום הראשון תישלח הודעה רק למנויים שבחרו בכך.",
                  )}
            </p>
          </div>
          {canDelete && (
            <button
              type="button"
              className={danger}
              disabled={disabled}
              onClick={() => {
                if (
                  confirm(
                    t(
                      "Удалить этот черновик?",
                      "Delete this draft?",
                      "למחוק טיוטה?",
                    ),
                  )
                )
                  void run(
                    () => deleteVideo(row.id),
                    () => close(""),
                  );
              }}
            >
              <Trash2 size={16} />
              {t("Удалить черновик", "Delete draft", "מחיקת טיוטה")}
            </button>
          )}
        </aside>
      </div>
      <div className={footer}>
        {status}
        <button
          className={secondary}
          type="button"
          disabled={disabled}
          onClick={() => close()}
        >
          {t("Отмена", "Cancel", "ביטול")}
        </button>
        <button
          className={secondary}
          value={keepStatus && !published ? "keep" : "draft"}
          disabled={disabled || invalid}
        >
          {published
            ? t("Снять с публикации", "Unpublish", "הסרה מפרסום")
            : keepStatus
              ? t("Сохранить изменения", "Save changes", "שמירת שינויים")
              : t("Сохранить черновик", "Save draft", "שמירת טיוטה")}
        </button>
        <button
          className={primary}
          value={published ? "keep" : "publish"}
          disabled={disabled || invalid || (!published && !selectedAuthor?.active)}
        >
          {published
            ? t("Сохранить изменения", "Save changes", "שמירת שינויים")
            : t("Опубликовать", "Publish", "פרסום")}
        </button>
      </div>
    </form>
  );
}
