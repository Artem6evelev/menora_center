"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Trash2,
  Video,
} from "lucide-react";
import {
  deleteAuthorProfile,
  saveAuthor,
  type getAdminAuthorsList,
  type authorCandidates,
} from "@/actions/authors.actions";
import { safeLink, authorInput } from "@/lib/media";
import { translate, type Locale } from "@/lib/locale";
import {
  Avatar,
  ImageField,
  LibrarySearch,
  box,
  panel,
  primary,
  secondary,
  danger,
  muted,
  label,
  root,
  editor,
  footer,
  useMediaAction,
} from "../media-ui";

type Row = Awaited<ReturnType<typeof getAdminAuthorsList>>[number];
type Props = {
  authors: Row[];
  people: Awaited<ReturnType<typeof authorCandidates>>;
  lang: Locale;
};

function name(row: Row) {
  return (
    row.profile.displayName ||
    [row.first, row.last].filter(Boolean).join(" ") ||
    row.profile.slug
  );
}

function lessonsUrl(slug: string, lang: Locale) {
  return (
    "/dashboard/videos?" +
    new URLSearchParams({ author: slug, lang }).toString()
  );
}

export default function AdminAuthorsClient({ authors, people, lang }: Props) {
  const action = useMediaAction(lang);
  const { t, status, clear } = action;
  const owners = new Set(authors.map((a) => a.profile.userId));
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Row | null>();
  const [recent, setRecent] = useState("");
  const list = authors
    .filter((row) =>
      (name(row) + " " + row.profile.slug)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.profile.id === recent) - Number(a.profile.id === recent),
    );
  const open = (row?: Row) => {
    setEditing(row ?? null);
    clear();
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  return (
    <section lang={lang} dir={lang === "he" ? "rtl" : "ltr"} className={root}>
      {editing !== undefined ? (
        <AuthorEditor
          row={editing}
          people={people.filter((p) => !owners.has(p.id))}
          lang={lang}
          action={action}
          close={(id) => {
            setEditing(undefined);
            if (id) {
              setRecent(id);
              setQuery("");
            }
            if (id === undefined) clear();
            window.scrollTo({ top: 0, behavior: "instant" });
          }}
        />
      ) : (
        <>
          <header className="flex flex-wrap gap-4 justify-between items-center">
            <h1 className="font-black tracking-tight text-3xl">
              {t("Авторы", "Authors", "מחברים")}{" "}
              <span className={muted}>· {authors.length}</span>
            </h1>
            <button className={primary} onClick={() => open()}>
              <Plus size={18} />{" "}
              {t("Создать автора", "Create author", "יצירת מחבר")}
            </button>
          </header>
          {status}
          <LibrarySearch
            title={t(
              "Поиск по имени или адресу профиля",
              "Search by name or profile URL",
              "חיפוש לפי שם או כתובת",
            )}
            value={query}
            onChange={setQuery}
          />
          <div
            className={
              panel + " divide-y divide-neutral-200 dark:divide-neutral-800"
            }
          >
            {!list.length && (
              <div className="text-center p-8 space-y-3">
                <p className={muted}>
                  {authors.length
                    ? t(
                        "Авторы не найдены",
                        "No authors found",
                        "לא נמצאו מחברים",
                      )
                    : t(
                        "Создайте первого автора. Регистрация лектора не потребуется.",
                        "Create your first author without an account.",
                        "אפשר ליצור מחבר ללא חשבון.",
                      )}
                </p>
                {query && (
                  <button className={secondary} onClick={() => setQuery("")}>
                    {t("Сбросить поиск", "Clear search", "ניקוי חיפוש")}
                  </button>
                )}
              </div>
            )}
            {list.map((row) => {
              const p = row.profile;
              const visible = p.isActive && row.available;
              const href = lessonsUrl(p.slug, lang);
              return (
                <article
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-4 sm:p-5"
                >
                  <div className="flex min-w-0 gap-3 items-center flex-1 basis-60">
                    <Avatar src={p.photoUrl || row.image} name={name(row)} />
                    <div className="min-w-0">
                      <h2 className="text-base font-bold leading-snug">
                        {visible ? (
                          <Link
                            className="hover:underline"
                            href={"/authors/" + encodeURIComponent(p.slug)}
                          >
                            {name(row)}{" "}
                            <ArrowUpRight
                              size={15}
                              className="inline text-neutral-500"
                            />
                          </Link>
                        ) : (
                          name(row)
                        )}
                      </h2>
                      <div className="flex gap-x-2 gap-y-1 text-xs items-center mt-1.5 flex-wrap text-neutral-600 dark:text-neutral-400">
                        <span
                          className={
                            visible
                              ? "text-emerald-700 dark:text-emerald-400 font-semibold"
                              : "font-semibold"
                          }
                        >
                          {visible
                            ? t("Опубликован", "Published", "פורסם")
                            : t("Скрыт", "Hidden", "מוסתר")}
                        </span>
                        <span>
                          ·{" "}
                          {p.userId
                            ? t("С аккаунтом", "Linked account", "חשבון מקושר")
                            : t("Без аккаунта", "No account", "ללא חשבון")}
                        </span>
                        <span>
                          · {t("Статьи", "Articles", "מאמרים")}{" "}
                          {row.articlesCount}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-x-2 flex-wrap">
                    <Link
                      href={href}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold py-3 px-2 hover:underline"
                    >
                      <Video size={16} /> {t("Уроки", "Lessons", "שיעורים")} ·{" "}
                      {row.videosCount}
                    </Link>
                    <button
                      className="inline-flex items-center gap-1.5 px-2 min-h-11 text-sm font-semibold hover:underline"
                      onClick={() => open(row)}
                    >
                      <Pencil size={14} /> {t("Изменить", "Edit", "עריכה")}
                    </button>
                    <Link className={secondary} href={href + "&new=1"}>
                      <Plus size={16} />{" "}
                      {t("Добавить урок", "Add lesson", "הוספת שיעור")}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

function AuthorEditor({
  row,
  people,
  lang,
  action,
  close,
}: Pick<Props, "people" | "lang"> & {
  row: Row | null;
  action: ReturnType<typeof useMediaAction>;
  close: (savedId?: string) => void;
}) {
  const { run, busy, status } = action;
  const t = translate(lang);
  const current = row?.profile;
  const [displayName, setName] = useState(row ? name(row) : "");
  const [photo, setPhoto] = useState(current?.photoUrl || "");
  const [slug, setSlug] = useState(current?.slug || "");
  const [bio, setBio] = useState(current?.shortBio || "");
  const [active, setActive] = useState(
    row ? row.available && row.profile.isActive : true,
  );
  const [userId, setUserId] = useState(current?.userId || "");
  const [uploading, setUploading] = useState(false);
  const [urls, setUrls] = useState({
    websiteUrl: current?.websiteUrl || "",
    donationLink: current?.donationLink || "",
    youtubeUrl: current?.youtubeUrl || "",
    telegramUrl: current?.telegramUrl || "",
    instagramUrl: current?.instagramUrl || "",
    facebookUrl: current?.facebookUrl || "",
  });
  const labels = {
    websiteUrl: t("Сайт", "Website", "אתר"),
    donationLink: t("Поддержка", "Support", "תמיכה"),
    youtubeUrl: "YouTube",
    telegramUrl: "Telegram",
    instagramUrl: "Instagram",
    facebookUrl: "Facebook",
  };
  const keys = Object.keys(labels) as (keyof typeof labels)[];
  const occupied =
    !!row && (row.videosCount + row.articlesCount > 0 || !!current?.userId);
  const disabled = busy || uploading;

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (disabled) return;
        void run(
          async () => {
            const parsed = authorInput.safeParse({
              id: current?.id,
              slug:
                slug.trim() && slug !== current?.slug ? slug.trim() : undefined,
              userId: userId || null,
              displayName,
              photoUrl: photo,
              shortBio: bio,
              isActive: active,
              ...urls,
            });
            if (!parsed.success)
              return {
                success: false,
                error: t(
                  "Проверьте имя, адрес профиля и ссылки HTTPS.",
                  "Check the name, profile URL and HTTPS links.",
                  "בדקו שם וקישורים מאובטחים.",
                ),
              };
            return saveAuthor(parsed.data);
          },
          (result) => close("id" in result ? result.id : current?.id),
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
          {t("Авторы", "Authors", "מחברים")}
        </button>
        <h1 className="text-2xl font-black tracking-tight">
          {row
            ? t("Изменить профиль", "Edit profile", "עריכת פרופיל")
            : t("Новый автор", "New author", "מחבר חדש")}
        </h1>
      </header>
      <div className={editor}>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <div className={panel + " p-4 sm:p-6 space-y-4"}>
            <label className={label}>
              <span>{t("Публичное имя", "Public name", "שם להצגה")}</span>
              <input
                className={box}
                required
                maxLength={150}
                name="displayName"
                dir="auto"
                value={displayName}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <ImageField
              name="photoUrl"
              title={t("Фото", "Photo", "תמונה")}
              lang={lang}
              value={photo}
              onChange={setPhoto}
              onBusy={setUploading}
            />
            <label className={label}>
              <span>{t("Описание", "Biography", "ביוגרפיה")}</span>
              <textarea
                name="shortBio"
                dir="auto"
                maxLength={5000}
                rows={4}
                className={box}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </label>
            <label className={label}>
              <span>{t("Адрес профиля", "Profile URL", "כתובת הפרופיל")}</span>
              <div dir="ltr" className="flex items-center gap-2">
                <span className={muted + " shrink-0 whitespace-nowrap"}>
                  /authors/
                </span>
                <input
                  name="slug"
                  value={slug}
                  dir="ltr"
                  onChange={(e) => setSlug(e.target.value)}
                  className={box}
                  maxLength={100}
                  required={!!row}
                  pattern={
                    slug !== current?.slug
                      ? "[a-z0-9]+(?:-[a-z0-9]+)*"
                      : undefined
                  }
                  title={t(
                    "Строчные латинские буквы, цифры и дефисы",
                    "Lowercase Latin letters, numbers and dashes",
                    "אותיות באנגלית, ספרות ומקפים",
                  )}
                  placeholder={t("Автоматически", "Automatic", "אוטומטי")}
                />
              </div>
              <span className={muted + " block text-xs font-normal"}>
                {t(
                  "Строчные латинские буквы, цифры и дефисы.",
                  "Lowercase Latin letters, numbers and dashes.",
                  "אותיות באנגלית, ספרות ומקפים.",
                )}
              </span>
            </label>
          </div>
          <details className={panel + " px-4 sm:px-6"}>
            <summary className="cursor-pointer font-bold py-4">
              {t(
                "Сайт, соцсети и поддержка",
                "Links and support",
                "רשתות וקישורים",
              )}
            </summary>
            <div className="grid gap-3 pb-5 sm:grid-cols-2">
              {keys.map((key) => (
                <label key={key} className={label}>
                  <span>{labels[key]}</span>
                  <input
                    type="url"
                    name={key}
                    dir="ltr"
                    placeholder="https://"
                    maxLength={2048}
                    className={box}
                    value={urls[key]}
                    onChange={(e) =>
                      setUrls({ ...urls, [key]: e.target.value })
                    }
                  />
                </label>
              ))}
            </div>
          </details>
          <details className={panel + " px-4 sm:px-6"}>
            <summary className="cursor-pointer font-bold py-4">
              {current?.userId
                ? t("Связанный аккаунт", "Linked account", "חשבון מקושר")
                : t(
                    "Связать с аккаунтом · необязательно",
                    "Link an account · optional",
                    "קישור לחשבון · רשות",
                  )}
            </summary>
            <div className="space-y-3 pb-5">
              {current?.userId ? (
                <p>
                  {[row?.first, row?.last].filter(Boolean).join(" ") || "—"}
                </p>
              ) : (
                <>
                  <select
                    name="userId"
                    aria-label={t("Аккаунт", "Account", "חשבון")}
                    className={box}
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                  >
                    <option value="">
                      {t("Без аккаунта", "No account", "ללא חשבון")}
                    </option>
                    {people.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.first} {p.last} · {p.id.slice(-6)}
                      </option>
                    ))}
                  </select>
                  <p className={muted}>
                    {t(
                      "Роль пользователя сохранится. После сохранения изменить связь здесь нельзя.",
                      "The role stays the same. Account links cannot be changed here.",
                      "תפקיד המשתמש יישמר. לא ניתן לשנות את הקישור כאן.",
                    )}
                  </p>
                </>
              )}
            </div>
          </details>
        </fieldset>
        <aside className="space-y-4 min-w-0 xl:sticky xl:top-24">
          <div className={panel + " p-5 space-y-4"}>
            <h2 className={muted + " font-bold"}>
              {t("Предпросмотр", "Preview", "תצוגה מקדימה")}
            </h2>
            <div className="flex gap-4 items-center">
              <Avatar src={photo || row?.image} name={displayName} size={72} />
              <p className="font-black text-xl leading-tight" dir="auto">
                {displayName || t("Имя автора", "Author name", "שם המחבר")}
              </p>
            </div>
            {bio && (
              <p
                dir="auto"
                className={
                  muted + " whitespace-pre-wrap max-h-44 overflow-y-auto"
                }
              >
                {bio}
              </p>
            )}
            <div className="flex flex-wrap gap-3 text-sm font-bold">
              {keys.map((key) => {
                const href = safeLink(urls[key].trim());
                return href ? (
                  <a
                    key={key}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline"
                  >
                    {labels[key]} ↗
                  </a>
                ) : null;
              })}
            </div>
            <label className="flex items-center gap-2 text-sm font-bold cursor-pointer pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <input
                type="checkbox"
                name="isActive"
                className="size-5 accent-amber-500"
                disabled={busy || row?.available === false}
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />
              {t("Показывать на сайте", "Publish profile", "הצגה באתר")}
            </label>
            {row?.available === false && (
              <p className={muted}>
                {t(
                  "Привязанный аккаунт отключён.",
                  "The linked account is disabled.",
                  "החשבון המקושר מושבת.",
                )}
              </p>
            )}
            <p className={muted + " flex items-start gap-2"}>
              {active ? (
                <Eye size={16} className="mt-0.5 shrink-0" />
              ) : (
                <EyeOff size={16} className="mt-0.5 shrink-0" />
              )}
              {active
                ? t(
                    "После сохранения профиль и опубликованные уроки будут доступны всем.",
                    "Profile and published lessons will be public.",
                    "הפרופיל והשיעורים שפורסמו יוצגו לכולם.",
                  )
                : t(
                    "Профиль и все уроки будут скрыты, в том числе по прямой ссылке.",
                    "Profile and lessons will be hidden even via direct links.",
                    "הפרופיל וכל השיעורים יוסתרו גם בקישור ישיר.",
                  )}
            </p>
          </div>
          {row && (
            <div className="space-y-1">
              <button
                type="button"
                className={danger}
                disabled={disabled || occupied}
                onClick={() => {
                  if (
                    confirm(
                      t(
                        "Удалить профиль автора без материалов?",
                        "Delete this empty profile?",
                        "האם למחוק את הפרופיל?",
                      ),
                    )
                  )
                    void run(
                      () => deleteAuthorProfile(row.profile.id),
                      () => close(""),
                    );
                }}
              >
                <Trash2 size={16} />{" "}
                {t("Удалить профиль", "Delete profile", "מחיקה")}
              </button>
              {occupied && (
                <p className={muted}>
                  {t(
                    "Есть связанные материалы или аккаунт. Профиль можно скрыть.",
                    "Profile linked to content or an account. You can hide it.",
                    "יש תוכן או חשבון מקושר. אפשר להסתיר את הפרופיל.",
                  )}
                </p>
              )}
            </div>
          )}
        </aside>
      </div>
      <div className={footer}>
        {status}
        <button
          type="button"
          disabled={disabled}
          className={secondary}
          onClick={() => close()}
        >
          {t("Отмена", "Cancel", "ביטול")}
        </button>
        <button disabled={disabled} className={primary}>
          {t("Сохранить", "Save", "שמירה")}
        </button>
      </div>
    </form>
  );
}
