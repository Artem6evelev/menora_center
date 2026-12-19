"use client";

import { useState } from "react";
import { youtubeId, watchUrl } from "@/lib/media";
import { LessonCover, TelegramPreview } from "./media-ui";
import {
  moderateContent,
  type getPendingContent,
} from "@/actions/moderation.actions";
import { Check, X, Newspaper, Video, Loader2 } from "lucide-react";

export default function ModerationClient({
  pendingData,
}: {
  pendingData: Awaited<ReturnType<typeof getPendingContent>>;
}) {
  const allItems = [
    ...pendingData.articles.map((a) => ({
      ...a,
      contentType: "news" as const,
    })),
    ...pendingData.videos.map((v) => ({ ...v, contentType: "video" as const })),
  ].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const [rejectId, setRejectId] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const [message, setMessage] = useState("");
  const decide = async (
    id: string,
    type: "news" | "video",
    decision: "approve" | "reject",
  ) => {
    if (isLoading) return;
    if (decision === "reject" && !comment.trim()) {
      setMessage("Напишите причину отказа");
      return;
    }
    setIsLoading(true);
    setMessage("");
    try {
      const result = await moderateContent(
        id,
        type,
        decision,
        decision === "reject" ? comment.trim() : undefined,
      );
      if (!result.success) {
        setMessage(result.error || "Не удалось сохранить решение.");
        return;
      }
      setMessage(
        decision === "approve"
          ? "Материал опубликован"
          : "Материал возвращён автору.",
      );
      setRejectId(null);
      setComment("");
    } catch {
      setMessage(
        "Не удалось подтвердить решение. Обновите страницу и проверьте результат.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (allItems.length === 0) {
    return (
      <div className="text-center py-20 bg-white dark:bg-neutral-900 rounded-3xl border border-dashed border-neutral-200 dark:border-neutral-800">
        {message && <p role="status">{message}</p>}
        <p className="text-xl font-bold text-neutral-400">
          Нет материалов на проверку 🎉
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {message && <p role="status">{message}</p>}
      {allItems.map((item) => (
        <div
          key={item.id}
          className="bg-white dark:bg-neutral-900 p-4 sm:p-6 [overflow-wrap:anywhere] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm"
        >
          <div className="flex flex-col xl:flex-row items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="px-2 py-1 rounded bg-neutral-100 dark:bg-neutral-800 text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
                  {item.contentType === "news" ? (
                    <Newspaper size={12} />
                  ) : (
                    <Video size={12} />
                  )}
                  {item.contentType === "news" ? "Статья" : "Видео"}
                </span>
                <span className="text-sm font-bold text-amber-600">
                  {item.contentType === "video"
                    ? item.speaker
                    : [item.author?.firstName, item.author?.lastName]
                        .filter(Boolean)
                        .join(" ")}
                </span>
              </div>
              <h3 className="text-xl font-bold mb-2">{item.title}</h3>
              {item.contentType === "video" && (
                <div className="mb-3 w-full max-w-sm">
                  <LessonCover id={youtubeId(item.link)} src={item.imageUrl} />
                </div>
              )}
              {item.contentType === "video" && !item.firstPublishedAt && (
                <TelegramPreview
                  title={item.title}
                  author={item.speaker || ""}
                />
              )}
              {item.contentType === "video" && youtubeId(item.link) && (
                <a
                  href={watchUrl(youtubeId(item.link)!)}
                  rel="noreferrer"
                  target="_blank"
                  className="text-sm text-blue-500 hover:underline"
                >
                  Смотреть видео на YouTube
                </a>
              )}
            </div>

            <div className="flex items-center gap-2 w-full xl:w-auto">
              {rejectId === item.id ? (
                <div className="flex flex-col gap-2 w-full md:min-w-[220px]">
                  <textarea
                    aria-label="Причина отказа"
                    maxLength={2000}
                    placeholder="Причина отказа (увидит автор)..."
                    className="w-full text-sm p-3 rounded-xl border bg-neutral-50 dark:bg-neutral-950 outline-none focus:border-red-500"
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() =>
                        decide(item.id, item.contentType, "reject")
                      }
                      disabled={isLoading}
                      className="flex-1 bg-red-500 text-white text-xs font-bold py-3 rounded-xl flex items-center justify-center gap-2"
                    >
                      {isLoading ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        "Отправить отказ"
                      )}
                    </button>
                    <button
                      onClick={() => setRejectId(null)}
                      className="px-4 bg-neutral-200 dark:bg-neutral-800 text-black dark:text-white text-xs font-bold rounded-xl"
                    >
                      Отмена
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <button
                    onClick={() => decide(item.id, item.contentType, "approve")}
                    disabled={isLoading}
                    className="px-6 py-3 bg-green-500 text-white rounded-xl font-bold text-sm hover:bg-green-600 transition-colors flex items-center gap-2"
                  >
                    <Check size={18} /> Одобрить
                  </button>
                  <button
                    onClick={() => {
                      setComment("");
                      setRejectId(item.id);
                    }}
                    className="px-4 py-3 bg-red-100 dark:bg-red-500/10 text-red-600 rounded-xl hover:bg-red-500 hover:text-white transition-colors"
                  >
                    <X size={18} aria-label="Отклонить" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
