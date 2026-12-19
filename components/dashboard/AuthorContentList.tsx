"use client";

import {
  type getAuthorContent,
  submitForReview,
  authorDeleteContent,
} from "@/actions/moderation.actions";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Send,
  Edit,
  Plus,
  X,
  Loader2,
  Trash2,
} from "lucide-react";
import { youtubeId } from "@/lib/media";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import LessonCoverField, {
  savedCover,
  useCoverPreview,
  type CoverChange,
} from "@/components/lessons/cover-editor/LessonCoverField";
import { saveLesson } from "@/components/lessons/cover-editor/save-lesson";
import { LessonCover, primary, secondary } from "./media-ui";
import { motion, AnimatePresence } from "framer-motion";

type Content = Awaited<ReturnType<typeof getAuthorContent>>;
type OwnLesson = Content["videos"][number];

export default function AuthorContentList({
  items,
  type,
  speaker,
  allowLessons = false,
}: {
  items: Content["articles"] | Content["videos"];
  type: "news" | "video";
  speaker?: string;
  allowLessons?: boolean;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const writing = useRef(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Стейт для формы видео
  const [videoTitle, setVideoTitle] = useState("");
  const [videoLink, setVideoLink] = useState("");
  const [videoCategory, setVideoCategory] = useState("");

  const [videoDescription, setVideoDescription] = useState("");
  const [editing, setEditing] = useState<OwnLesson>();
  const [message, setMessage] = useState("");
  const [change, setChange] = useState<CoverChange>(undefined);
  const [reading, setReading] = useState(false);
  const savedUrl = savedCover(editing?.imageUrl);
  const image = useCoverPreview(change, savedUrl);
  const busy = isSubmitting || reading || refreshing;
  const close = () => {
    setIsAdding(false);
    setChange(undefined);
    setEditing(undefined);
  };
  const open = (item?: OwnLesson) => {
    setMessage("");
    setChange(undefined);
    setEditing(item);
    setVideoTitle(item?.title || "");
    setVideoLink(item?.link || "");
    setVideoCategory(item?.category || "");
    setVideoDescription(item?.description || "");
    setIsAdding(true);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const handleSendToReview = async (id: string, revision?: string) => {
    setLoadingId(id);
    setMessage("");
    try {
      await submitForReview(id, type, revision);
      setMessage("Отправлено на проверку");
    } catch {
      setMessage(
        "Не удалось подтвердить отправку. Обновите страницу и проверьте статус.",
      );
    } finally {
      setLoadingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Удалить безвозвратно?")) return;
    setDeletingId(id);
    setMessage("");
    try {
      const result = await authorDeleteContent(id, type);
      setMessage(
        result.success ? "Материал удалён" : "Не удалось удалить материал",
      );
    } catch {
      setMessage("Не удалось подтвердить удаление");
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreateVideo = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (writing.current || busy || !videoTitle.trim() || !youtubeId(videoLink) || !allowLessons) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const submit = submitter instanceof HTMLButtonElement && submitter.value === "submit";
    writing.current = true;
    setIsSubmitting(true);
    setMessage("");
    try {
      const result = await saveLesson(event.currentTarget, {
        scope: "author",
        lang: "ru",
        lesson: editing,
        change,
        intent: submit ? "submit" : editing?.status === "rejected" ? "keep" : "draft",
      });
      if (result.success) {
        startRefresh(() => {
          close();
          setMessage(submit ? "Отправлено на проверку"
            : editing?.status === "rejected" ? "Изменения сохранены" : "Черновик сохранён");
          router.refresh();
        });
      } else {
        setMessage(result.error);
      }
    } catch {
      setMessage("Не удалось подтвердить сохранение. Проверьте список уроков.");
    } finally {
      writing.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3 justify-between items-center mb-2">
        <h2 className="text-2xl font-black">
          {type === "news" ? "Мои Статьи" : "Мои Видео"}
        </h2>

        {type === "news" ? (
          // 🔥 ДОБАВЛЕНО ?asAuthor=true
          <Link
            href="/dashboard/news/create?asAuthor=true"
            className="flex items-center gap-2 bg-[#FFB800] text-black px-4 py-2 rounded-xl font-bold hover:bg-amber-400 transition-colors"
          >
            <Plus size={18} /> Создать статью
          </Link>
        ) : allowLessons && (
          <button
            type="button"
            disabled={busy || !!loadingId || !!deletingId}
            onClick={() => isAdding ? close() : open()}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-colors ${isAdding ? "bg-neutral-200 text-black" : "bg-[#FFB800] text-black hover:bg-amber-400"}`}
          >
            {isAdding ? <X size={18} /> : <Plus size={18} />}
            {isAdding ? "Отмена" : "Добавить видео"}
          </button>
        )}
      </div>

      {type === "video" && !allowLessons && (
        <p role="status">Чтобы добавлять уроки, обратитесь к администратору для активации профиля лектора.</p>
      )}
      {message && !isAdding && <p role="status">{message}</p>}
      <AnimatePresence>
        {isAdding && type === "video" && allowLessons && (
          <motion.form
            key={editing?.id ?? "new"}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            onSubmit={handleCreateVideo}
            className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4 sm:p-6 rounded-2xl overflow-hidden"
          >
            <fieldset disabled={busy} className="min-w-0 grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-[10px] uppercase tracking-widest font-black text-neutral-500 mb-2">
                  Название видео
                </label>
                <input
                  required
                  aria-label="Название видео"
                  name="title"
                  maxLength={200}
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                  className="w-full p-3 rounded-xl border bg-white dark:bg-neutral-950 text-sm outline-none"
                  placeholder="Секреты Торы..."
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-widest font-black text-neutral-500 mb-2">
                  Ссылка на YouTube
                </label>
                <input
                  required
                  type="url"
                  aria-label="Ссылка на YouTube"
                  name="link"
                  readOnly={
                    !!editing?.firstPublishedAt && !!youtubeId(editing.link)
                  }
                  maxLength={2048}
                  value={videoLink}
                  onChange={(e) => setVideoLink(e.target.value)}
                  className="w-full p-3 rounded-xl border bg-white dark:bg-neutral-950 text-sm outline-none"
                  placeholder="https://youtu.be/..."
                />
              </div>
              {videoLink && !youtubeId(videoLink) && (
                <p
                  role="alert"
                  className="md:col-span-2 text-sm text-red-700 dark:text-red-300"
                >
                  Проверьте ссылку на YouTube
                </p>
              )}
              <label className="md:col-span-2">
                <span className="block text-[10px] uppercase tracking-widest font-black text-neutral-500 mb-2">
                  Описание
                </span>
                <textarea
                  name="description"
                  rows={3}
                  value={videoDescription}
                  maxLength={5000}
                  className="w-full p-3 rounded-xl border bg-white dark:bg-neutral-950 text-sm"
                  onChange={(e) => setVideoDescription(e.target.value)}
                />
              </label>
              <div className="md:col-span-2">
                <label className="block text-[10px] uppercase tracking-widest font-black text-neutral-500 mb-2">
                  Категория (Тема)
                </label>
                <input
                  aria-label="Категория"
                  name="category"
                  maxLength={255}
                  value={videoCategory}
                  onChange={(e) => setVideoCategory(e.target.value)}
                  className="w-full p-3 rounded-xl border bg-white dark:bg-neutral-950 text-sm outline-none"
                  placeholder="Недельная глава..."
                />
              </div>
              <div className="md:col-span-2 flex flex-col md:flex-row gap-4">
                <LessonCoverField
                  title={videoTitle}
                  topic={videoCategory}
                  author={speaker}
                  savedUrl={savedUrl}
                  disabled={busy}
                  value={change}
                  onChange={setChange}
                  onReading={setReading}
                />
                {(image || youtubeId(videoLink)) && (
                  <div className="w-full md:w-56 max-w-sm shrink-0 rounded-xl overflow-hidden self-start">
                    <LessonCover id={youtubeId(videoLink)} src={image} />
                  </div>
                )}
              </div>
            </fieldset>
            {message && <p className="pb-3 text-red-700 dark:text-red-300" role="alert">{message}</p>}
            <div className="flex flex-wrap gap-2 justify-end">
              <button
                className={secondary}
                disabled={busy || !youtubeId(videoLink) || !videoTitle.trim()}
                type="submit"
                value="draft"
              >
                {isSubmitting && <Loader2 size={16} className="animate-spin" />}
                {editing?.status === "rejected" ? "Сохранить изменения" : "Сохранить как черновик"}
              </button>
              <button
                className={primary}
                disabled={busy || !youtubeId(videoLink) || !videoTitle.trim()}
                type="submit"
                value="submit"
              >
                <Send size={16} /> Отправить на проверку
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* СПИСОК КОНТЕНТА */}
      {items.length === 0 && !isAdding ? (
        <div className="text-center py-12 bg-neutral-50 dark:bg-neutral-900/50 rounded-3xl border border-dashed border-neutral-300 dark:border-neutral-800">
          <p className="text-neutral-500">
            У вас пока нет добавленных {type === "news" ? "статей" : "видео"}.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="bg-white dark:bg-neutral-900 p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 group hover:border-amber-500/30 transition-colors"
            >
              <div className="flex gap-3 items-start min-w-0">
                {"link" in item && (
                  <div className="w-16 sm:w-28 rounded-lg overflow-hidden shrink-0">
                    <LessonCover id={youtubeId(item.link)} src={item.imageUrl} />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  {"category" in item && item.category && (
                    <span className="text-[10px] font-black uppercase text-neutral-400 block mb-1">
                      {item.category}
                    </span>
                  )}
                  <h3 className="font-bold text-lg leading-tight [overflow-wrap:anywhere]">
                    {item.title}
                  </h3>

                  {/* Бейджик Статуса */}
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    {item.status === "published" && (
                      <span className="flex items-center gap-1 text-xs font-bold bg-green-100 text-green-700 px-2 py-1 rounded-md">
                        <CheckCircle2 size={14} /> Опубликовано
                      </span>
                    )}
                    {item.status === "pending" && (
                      <span className="flex items-center gap-1 text-xs font-bold bg-blue-100 text-blue-700 px-2 py-1 rounded-md">
                        <Clock size={14} /> На проверке
                      </span>
                    )}
                    {item.status === "draft" && (
                      <span className="flex items-center gap-1 text-xs font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-600 px-2 py-1 rounded-md">
                        Черновик
                      </span>
                    )}
                    {item.status === "rejected" && (
                      <span className="flex items-center gap-1 text-xs font-bold bg-red-100 text-red-700 px-2 py-1 rounded-md">
                        <AlertCircle size={14} /> Отклонено
                      </span>
                    )}
                  </div>

                  {item.status === "rejected" && item.rejectionReason && (
                    <div className="mt-3 p-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-900/50 rounded-xl">
                      <p className="text-sm text-red-800 dark:text-red-400">
                        <strong>Причина отказа:</strong> {item.rejectionReason}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Кнопки управления */}
              <div className="flex flex-wrap items-center gap-2 md:max-w-[55%]">
                {(type === "news" || allowLessons) && (item.status === "draft" || item.status === "rejected") && (
                  <button
                    onClick={() => handleSendToReview(item.id, "link" in item ? item.revision : undefined)}
                    disabled={isAdding || loadingId === item.id}
                    className="flex items-center gap-2 bg-black dark:bg-white text-white dark:text-black px-4 py-2.5 rounded-xl text-xs font-bold hover:scale-95 transition-transform disabled:opacity-50"
                  >
                    <Send size={14} />{" "}
                    {loadingId === item.id
                      ? "Отправка..."
                      : "Отправить на проверку"}
                  </button>
                )}

                {"link" in item && allowLessons &&
                  !item.isPublished &&
                  ["draft", "rejected"].includes(item.status) && (
                    <button
                      type="button"
                      aria-label="Изменить черновик"
                      disabled={isAdding || !!loadingId || !!deletingId}
                      onClick={() => open(item)}
                      className="w-10 h-10 flex items-center justify-center bg-neutral-100 dark:bg-neutral-800 rounded-xl hover:bg-amber-500 hover:text-white transition-colors"
                    >
                      <Edit size={16} />
                    </button>
                  )}
                {(!("link" in item) ||
                  (!item.isPublished &&
                    !item.firstPublishedAt &&
                    ["draft", "rejected"].includes(item.status))) && (
                  <button
                    aria-label="Удалить материал"
                    onClick={() => handleDelete(item.id)}
                    disabled={isAdding || deletingId === item.id}
                    className="w-10 h-10 flex items-center justify-center bg-neutral-100 dark:bg-neutral-800 rounded-xl hover:bg-red-500 hover:text-white transition-colors text-neutral-400"
                  >
                    {deletingId === item.id ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Trash2 size={16} />
                    )}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
