"use client";

import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { translate, type Locale } from "@/lib/locale";
import { coverUrl } from "@/lib/media";
import LessonCoverButton from "./LessonCoverButton";

// undefined leaves the saved cover untouched. null explicitly removes it.
export type CoverChange = File | null | undefined;

type Props = {
  title: string;
  author?: string;
  topic?: string;
  lang?: Locale;
  disabled?: boolean;
  savedUrl: string | null;
  value: CoverChange;
  onChange: (next: CoverChange) => void;
  onReading: (busy: boolean) => void;
};

export function savedCover(src?: string | null) {
  const url = coverUrl(src);
  return url && !/^https:\/\/(?:i(?:\d+)?\.ytimg\.com|img\.youtube\.com)\//i.test(url)
    ? url : null;
}

// The existing form's preview owns this URL. The file input and the dialog
// both update the same pending file; no network request occurs until save.
export function useCoverPreview(value: CoverChange, savedUrl: string | null) {
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => {
    if (!value) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(value);
    setPreview({ file: value, url });
    return () => URL.revokeObjectURL(url);
  }, [value]);

  return value === undefined ? savedUrl
    : value && preview?.file === value ? preview.url : null;
}

// Keep large ready-made covers below the function request limit, including
// multipart overhead. The server still authorizes, decodes and normalizes the file.
async function compactCover(photo: ImageBitmap): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error();
  const scale = Math.max(canvas.width / photo.width, canvas.height / photo.height);
  const width = photo.width * scale;
  const height = photo.height * scale;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(photo, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.94));
  if (!blob || !blob.size || blob.size > 4_000_000) throw new Error();
  return new File([blob], "cover.jpg", { type: "image/jpeg" });
}

export default function LessonCoverField({
  savedUrl, value, onChange, onReading, lang = "ru", ...props
}: Props) {
  const upload = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const t = translate(lang);
  const label = t("Обложка урока", "Lesson cover", "תמונת השיעור");
  const change = (next: CoverChange) => {
    setError("");
    onChange(next);
  };

  async function choose(file: File) {
    const problem = t(
      "Выберите один файл JPG, PNG или WebP до 10 МБ и 24 Мп.",
      "Choose one JPG, PNG or WebP up to 10 MB and 24 MP.",
      "בחרו קובץ JPG, PNG או WebP יחיד עד 10 מ״ב ו־24 מגה פיקסל.",
    );
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        !file.size || file.size > 10 * 1024 * 1024) {
      setError(problem);
      return;
    }
    setError("");
    onReading(true);
    try {
      const photo = await createImageBitmap(file);
      try {
        const pixels = photo.width * photo.height;
        if (!pixels || pixels > 24_000_000) setError(problem);
        else change(file.size > 4_000_000 ? await compactCover(photo) : file);
      } finally {
        photo.close();
      }
    } catch {
      setError(problem);
    } finally {
      onReading(false);
    }
  }

  return (
    <section data-lesson-cover="" aria-label={label} className="space-y-2 min-w-0">
      <h3 className="text-sm font-bold">{label}</h3>
      <div className="flex flex-wrap items-center gap-2">
        <LessonCoverButton {...props} lang={lang} value={value} onApply={async file => change(file)} />
        <input hidden type="file" data-lesson-upload="" ref={upload} disabled={props.disabled}
          accept="image/jpeg,image/png,image/webp" onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void choose(file);
          }} />
        <button type="button" disabled={props.disabled} onClick={() => upload.current?.click()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-neutral-200 px-4 text-sm font-semibold hover:border-amber-500 dark:border-neutral-700 disabled:opacity-50">
          <Upload size={16} aria-hidden />
          {t("Загрузить", "Upload", "העלאה")}
        </button>
      </div>
      <p className="text-sm text-neutral-600 dark:text-neutral-400" role="status">
        {value === null
          ? t("После сохранения появится миниатюра YouTube.", "Saving will restore the YouTube thumbnail.", "בשמירה תוחזר התמונה מ־YouTube.")
          : value
            ? t("Новая обложка появится после сохранения урока.", "Save the lesson to update its cover.", "שמרו את השיעור לעדכון התמונה.")
            : t("JPG, PNG или WebP до 10 МБ. Формат 16∶9.", "JPG, PNG or WebP up to 10 MB. Ratio 16∶9.", "JPG, PNG או WebP עד 10 מ״ב. יחס 16∶9.")}
      </p>
      {error && <p role="alert" className="text-red-700 dark:text-red-300 text-sm">{error}</p>}
      {(value !== undefined || savedUrl) && (
        <div className="flex flex-wrap gap-x-3 items-center text-sm font-medium">
          {value !== undefined && (
            <button type="button" disabled={props.disabled} className="min-h-11 underline"
              onClick={() => change(undefined)}>
              {t("Отменить изменения", "Undo cover changes", "ביטול שינויים בתמונה")}
            </button>
          )}
          {savedUrl && value !== null && (
            <button type="button" disabled={props.disabled} className="min-h-11 underline"
              onClick={() => change(null)}>
              {t("Вернуть обложку YouTube", "Restore YouTube thumbnail", "שחזור תמונת YouTube")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export function appendLessonCover(data: FormData, change: CoverChange) {
  data.delete("lessonCover");
  data.delete("removeLessonCover");
  if (change === null) data.set("removeLessonCover", "1");
  else if (change) data.set("lessonCover", change, "menorah-lesson.jpg");
}
