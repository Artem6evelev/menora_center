"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Search,
  Upload,
  Video,
} from "lucide-react";
import { uploadMediaImage } from "@/actions/media-image";
import { translate, type Locale } from "@/lib/locale";
import { coverUrl, safeLink, thumbnail } from "@/lib/media";
import { videoCaption } from "@/lib/telegram/video-copy";

export const box =
  "block w-full min-w-0 rounded-xl bg-white dark:bg-neutral-950 px-3 py-2.5 border border-neutral-300 dark:border-neutral-700 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none text-base sm:text-sm font-normal text-neutral-900 dark:text-neutral-100";
export const panel =
  "rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm min-w-0 text-neutral-950 dark:text-neutral-100";
const button =
  "inline-flex items-center justify-center gap-2 px-4 min-h-11 py-2 rounded-xl font-bold text-sm transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:opacity-50 disabled:cursor-not-allowed";
export const primary =
  button + " bg-[#FFB800] text-black enabled:hover:bg-amber-400";
export const secondary =
  button +
  " bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700";
export const danger =
  button + " text-red-700 dark:text-red-300 hover:bg-red-500/10";
export const muted = "text-sm text-neutral-600 dark:text-neutral-400";
export const label = "block min-w-0 space-y-1.5 text-sm font-semibold";
export const root =
  "max-w-6xl mx-auto space-y-5 text-neutral-950 dark:text-neutral-100 [overflow-wrap:anywhere] [&_input]:scroll-mt-24 [&_textarea]:scroll-mt-24";
export const footer =
  "flex flex-wrap items-center justify-end gap-2 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950";
export const editor =
  "grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] items-start";

export function MediaUnavailable() {
  return (
    <div role="status" className={panel + " p-6"}>
      <h1 className="font-bold text-xl">Нужно обновить базу данных</h1>
      <p className={muted + " mt-2"}>
        Управление авторами и уроками станет доступно после установки
        обновления.
      </p>
    </div>
  );
}

export function MediaLoading() {
  return (
    <p className="flex items-center gap-2" role="status">
      <Loader2 className="motion-safe:animate-spin" size={18} /> Загрузка…
    </p>
  );
}

export function MediaError({ reset }: { reset: () => void }) {
  return (
    <div role="alert" className={panel + " p-6 space-y-4"}>
      <p>Не удалось загрузить материалы.</p>
      <button className={secondary} onClick={reset}>
        Попробовать снова
      </button>
    </div>
  );
}

type Result = { success: boolean; error?: string };
export function useMediaAction(lang: Locale) {
  const t = translate(lang);
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const lock = useRef(false);
  const [saving, setBusy] = useState(false);
  const busy = saving || refreshing;
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  async function run<T extends Result>(
    fn: () => Promise<T>,
    done: (result: T) => void,
  ) {
    if (lock.current || refreshing) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const result = await fn();
      if (!result.success) {
        setFailed(true);
        setMessage(
          result.error ||
            t(
              "Проверьте поля и связанные материалы",
              "Check fields and linked items",
              "בדקו את השדות והתוכן המקושר",
            ),
        );
        return;
      }
      startRefresh(() => {
        setMessage(t("Изменения сохранены", "Changes saved", "השינויים נשמרו"));
        done(result);
        router.refresh();
      });
    } catch {
      setFailed(true);
      setMessage(
        t(
          "Не удалось сохранить изменения. Обновите страницу и проверьте результат.",
          "Unable to save changes. Please refresh and verify.",
          "השמירה נכשלה. יש לרענן ולבדוק את התוצאה.",
        ),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return {
    run,
    busy,
    t,
    clear: () => setMessage(""),
    status:
      busy || message ? (
        <div
          role={failed ? "alert" : "status"}
          className={
            "flex flex-1 items-center gap-2 text-sm font-medium rounded-xl px-3 py-2 " +
            (failed
              ? "bg-red-500/10 text-red-700 dark:text-red-300"
              : "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300")
          }
        >
          {busy ? (
            <Loader2 className="motion-safe:animate-spin shrink-0" size={17} />
          ) : failed ? (
            <AlertCircle size={17} className="shrink-0" />
          ) : (
            <CheckCircle2 size={17} className="shrink-0" />
          )}
          {busy ? t("Сохранение…", "Saving…", "שומר…") : message}
        </div>
      ) : null,
  };
}

export function LibrarySearch({
  title,
  value,
  onChange,
}: {
  title: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block relative min-w-0 flex-1">
      <Search
        aria-hidden
        size={17}
        className="absolute start-3.5 top-1/2 -translate-y-1/2 text-neutral-500"
      />
      <input
        className={box + " ps-10"}
        type="search"
        aria-label={title}
        placeholder={title}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function Avatar({
  name,
  src,
  size = 48,
}: {
  name: string;
  src?: string | null;
  size?: number;
}) {
  const [failed, setFailed] = useState("");
  const url = safeLink(src);
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300 font-bold overflow-hidden"
      style={{ width: size, height: size, fontSize: size * 0.35 }}
    >
      {url && failed !== url ? (
        <Image
          unoptimized
          alt=""
          width={size}
          height={size}
          className="object-cover size-full"
          src={url}
          referrerPolicy="no-referrer"
          onError={() => setFailed(url)}
        />
      ) : (
        name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0])
          .join("")
          .toUpperCase() || "M"
      )}
    </span>
  );
}

export function LessonCover({
  id,
  src,
}: {
  id?: string | null;
  src?: string | null;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const source = src?.startsWith("blob:") ? src : coverUrl(src);
  const url = [source, id && thumbnail(id)].find(
    (item) => item && !failed.includes(item),
  );
  return (
    <span className="flex items-center justify-center w-full aspect-video overflow-hidden bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
      {url ? (
        <Image
          unoptimized
          width={480}
          height={270}
          src={url}
          alt=""
          className="object-cover size-full"
          referrerPolicy="no-referrer"
          onError={() => setFailed((list) => [...list, url])}
        />
      ) : (
        <Video size={36} aria-hidden />
      )}
    </span>
  );
}

// Resize before the server action body limit and discard camera metadata.
async function prepareImage(file: File) {
  if (
    !["image/jpeg", "image/png"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    return null;
  const bitmap = await createImageBitmap(file);
  try {
    const ratio = Math.min(1280 / Math.max(bitmap.width, bitmap.height), 1);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * ratio);
    canvas.height = Math.round(bitmap.height * ratio);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.9, 0.76, 0.6]) {
      const jpeg = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (jpeg && jpeg.size <= 800 * 1024) return jpeg;
    }
    return null;
  } finally {
    bitmap.close();
  }
}

export function ImageField({
  name,
  title,
  value,
  lang,
  onChange,
  onBusy,
}: {
  name: string;
  title: string;
  value: string;
  lang: Locale;
  onChange: (url: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const t = translate(lang);
  const file = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  async function upload(image: File) {
    const fallback = t(
      "Проверьте файл JPG или PNG до 10 МБ либо вставьте ссылку.",
      "Use JPG or PNG up to 10 MB or paste a link.",
      "בחרו JPG או PNG עד 10 מ״ב או הזינו קישור.",
    );
    setUploading(true);
    onBusy(true);
    setError("");
    try {
      const bytes = await prepareImage(image);
      if (!bytes) return setError(fallback);
      const data = new FormData();
      data.set("file", bytes, "image.jpg");
      const result = await uploadMediaImage(data);
      if (result.success && result.url) onChange(result.url);
      else setError(result.error || fallback);
    } catch {
      setError(fallback);
    } finally {
      setUploading(false);
      onBusy(false);
    }
  }
  return (
    <div className={label}>
      <label htmlFor={name}>{title}</label>
      <div className="flex flex-wrap gap-2 items-center">
        <input
          className={box + " flex-1 basis-40"}
          id={name}
          name={name}
          type="url"
          maxLength={2048}
          placeholder="https://"
          dir="ltr"
          value={value}
          disabled={uploading}
          onChange={(e) => {
            setError("");
            onChange(e.target.value);
          }}
        />
        <input
          ref={file}
          type="file"
          accept="image/jpeg,image/png"
          hidden
          onChange={(e) => {
            const next = e.target.files?.[0];
            e.target.value = "";
            if (next) void upload(next);
          }}
        />
        <button
          type="button"
          className={secondary}
          disabled={uploading}
          onClick={() => file.current?.click()}
        >
          <Upload size={16} />{" "}
          {uploading
            ? t("Загрузка…", "Uploading…", "מעלה…")
            : t("Загрузить", "Upload", "העלאה")}
        </button>
      </div>
      <p className={muted + " text-xs font-normal"}>
        {t(
          "Ссылка HTTPS или файл JPG, PNG до 10 МБ. Загрузка сразу создаёт публичную ссылку.",
          "HTTPS or JPG, PNG up to 10 MB. Upload creates a public URL.",
          "קישור מאובטח או קובץ עד 10 מ״ב. העלאה יוצרת קישור ציבורי.",
        )}
      </p>
      {error && (
        <p role="alert" className="text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

export function TelegramPreview({
  title,
  author,
  lang = "ru",
}: {
  title: string;
  author: string;
  lang?: Locale;
}) {
  const t = translate(lang);
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-bold py-3">
        {t(
          "Уведомление в Telegram",
          "Telegram preview",
          "תצוגה מקדימה של ההודעה",
        )}
      </summary>
      <div className="rounded-xl bg-neutral-100 dark:bg-neutral-800 p-3 space-y-2">
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]" dir="auto">
          {videoCaption(title.trim() || "…", author || "…", lang)}
        </p>
        <div className="grid gap-1 text-center text-xs font-semibold text-blue-800 dark:text-blue-200">
          <span className="bg-blue-500/10 rounded-lg py-2">
            {t("Смотреть урок", "Watch lesson", "צפייה בשיעור")}
          </span>
          <span className="bg-blue-500/10 rounded-lg py-2">
            {t(
              "Все уроки автора",
              "All lessons by the author",
              "כל שיעורי המחבר",
            )}
          </span>
        </div>
      </div>
    </details>
  );
}
