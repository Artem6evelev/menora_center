"use server";
import { db } from "@/lib/db";
import { videos, telegramBroadcasts as campaigns } from "@/lib/db/schema";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { publicVideos } from "@/lib/public-authors";
import { reportReadFailure } from "@/lib/public-content";
import {
  writeVideo,
  refreshMedia,
  requireMediaAdmin,
  lockAdmin,
} from "@/lib/media-write";
import { progressFields } from "@/lib/telegram/broadcast";
import { videoColumns } from "@/lib/media/video-access";
import { z } from "zod";

export async function getVideos() {
  try {
    return await publicVideos();
  } catch (error) {
    reportReadFailure("videos", error);
    throw Error("Не удалось загрузить уроки");
  }
}
export async function getAdminVideos() {
  await requireMediaAdmin();
  const rows = await db
    .select({ video: videos, revision: videoColumns.revision, progress: progressFields })
    .from(videos)
    .leftJoin(campaigns, eq(campaigns.videoId, videos.id))
    .orderBy(desc(videos.createdAt));
  return rows.map(({ video, revision, progress: p }) => ({
    revision,
    ...video,
    notification:
      !p?.id || !p.count
        ? "none"
        : p.sending || (p.queued && p.queued < p.count)
          ? "sending"
          : p.queued
            ? "queued"
            : p.delivered === p.count
              ? "done"
              : p.delivered
                ? "partial"
                : "error",
    stats: p?.id ? p : null,
  }));
}
export async function saveVideo(input: unknown) {
  return writeVideo((await requireMediaAdmin()).id, input);
}
export async function deleteVideo(id: string) {
  const actor = await requireMediaAdmin();
  try {
    const rows = await db.transaction(async (tx) => {
      await lockAdmin(tx, actor.id);
      return tx
        .delete(videos)
        .where(
          and(
            eq(videos.id, z.string().uuid().parse(id)),
            eq(videos.isPublished, false),
            isNull(videos.firstPublishedAt),
            inArray(videos.status, ["draft", "rejected"]),
            sql`not exists (select 1 from telegram_broadcasts c where c.video_id=${videos.id})`,
          ),
        )
        .returning({ id: videos.id });
    });
    if (!rows.length) throw Error("missing");
    refreshMedia();
    return { success: true as const };
  } catch {
    return {
      success: false as const,
      error:
        "Можно удалить только неопубликованный черновик без истории рассылок.",
    };
  }
}
