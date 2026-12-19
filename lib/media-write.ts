import "server-only";
import { db } from "@/lib/db";
import { users, authorProfiles, videos, notifications } from "@/lib/db/schema";
import { eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { isStaff } from "@/lib/community/policy";
import { canEnterDashboard } from "@/lib/community/questionnaire";
import { requireStaff } from "@/lib/community/server";
import { videoInput, watchUrl, youtubeId } from "./media";
import { mediaReady } from "./public-authors";
import { enqueueVideo } from "./telegram/video-notifications";
import { z } from "zod";
import { videoColumns } from "./media/video-access";
import { storeCover, discardNewCover } from "./media/cover-store";
import type { PreparedLessonCover } from "./media/prepare-lesson-cover";
import { canManageLessonCover } from "./media/lesson-cover-policy";

export { mediaReady };
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function requireMediaAdmin() {
  const actor = await requireStaff();
  if (actor.role !== "superadmin")
    throw Error("Нет доступа к управлению видеотекой");
  if (!(await mediaReady()))
    throw Error("Для управления видеотекой требуется обновление базы данных");
  return actor;
}
export async function lockedActor(tx: Transaction, id: string) {
  const [actor] = await tx
    .select()
    .from(users)
    .where(eq(users.id, id))
    .for("share");
  if (!actor || actor.identityDisabledAt || !canEnterDashboard(actor))
    throw Error("Нет доступа");
  return actor;
}
export async function lockAdmin(tx: Transaction, id: string) {
  const actor = await lockedActor(tx, id);
  if (actor.role !== "superadmin") throw Error("Нет доступа");
}

export function refreshMedia() {
  for (const path of [
    "/",
    "/lessons",
    "/authors",
    "/sitemap.xml",
    "/dashboard/authors",
    "/dashboard/videos",
    "/dashboard/author-profile",
    "/dashboard/moderation",
    "/dashboard/telegram",
  ])
    revalidatePath(path);
  revalidatePath("/authors/[slug]", "page");
  revalidatePath("/lessons/[id]", "page");
}

type CoverWrite = {
  revision: string | null;
  intent: "draft" | "publish" | "submit" | "keep";
  cover: PreparedLessonCover;
};

async function lockUpload(tx: Transaction, url: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${url}, 0))`);
}

// A lost COMMIT response can mean success. Wait for the write to finish and
// resolve the reference on a fresh transaction. Never unlink a prior object.
async function reconcileUpload(url: string) {
  try {
    return await db.transaction(async (tx) => {
      await lockUpload(tx, url);
      const [linked] = await tx.select({ id: videos.id }).from(videos).where(eq(videos.imageUrl, url));
      if (!linked) await discardNewCover(url);
      return linked;
    });
  } catch {
    console.warn("Не удалось проверить привязку новой обложки. Нужна сверка.");
    return null;
  }
}

export async function writeVideo(
  actorId: string,
  raw: unknown,
  mode: "admin" | "author" | "approve" = "admin",
  change?: CoverWrite,
) {
  let result: { id: string };
  let uploaded: string | undefined;
  try {
    if (change?.cover.kind === "replace") {
      const path = "/api/lessons/covers/" + change.cover.fileName.slice(0, -4);
      await storeCover(path, change.cover.bytes);
      uploaded = path;
    }
    result = await db.transaction(async (tx) => {
      if (uploaded) await lockUpload(tx, uploaded);
      const actor = await lockedActor(tx, actorId);
      if (
        mode === "admin"
          ? actor.role !== "superadmin"
          : !isStaff(actor) && !(mode === "author" && actor.role === "author")
      )
        throw Error("forbidden");
      const id =
        mode === "approve"
          ? z.string().uuid().parse(raw)
          : videoInput.parse(raw).id;
      const [old] = id
        ? await tx.select(videoColumns).from(videos).where(eq(videos.id, id)).for("update")
        : [];
      if (id && !old) throw Error("missing");
      if (change && (old?.revision ?? null) !== change.revision) throw Error("stale");
      const preserve = change?.intent === "keep";
      if (preserve && (!old || old.isPublished !== (old.status === "published"))) throw Error("changed");
      if (mode === "approve" && (old?.status !== "pending" || old.isPublished))
        throw Error("changed");
      const { id: videoId, ...data } = videoInput.parse(
        mode === "approve"
          ? {
              id,
              title: old.title,
              description: old.description,
              category: old.category,
              authorProfileId: old.authorProfileId,
              link: old.link,
              isPublished: true,
            }
          : raw,
      );
      const [profile] = await tx
        .select()
        .from(authorProfiles)
        .where(eq(authorProfiles.id, data.authorProfileId))
        .for("share");
      if (!profile || (data.isPublished && !profile.isActive))
        throw Error("inactive");
      if (change && !canManageLessonCover(old
        ? {mode:"edit", actor, authorProfile:profile, video:old}
        : {mode:"create", actor, authorProfile:profile})) throw Error("forbidden");
      if (mode === "approve" && old.authorId !== profile.userId)
        throw Error("changed");
      if (profile.userId !== null) {
        const [user] = await tx
          .select({ disabled: users.identityDisabledAt })
          .from(users)
          .where(eq(users.id, profile.userId))
          .for("share");
        if (!user || user.disabled) throw Error("inactive");
      }
      if (
        mode === "author" &&
        (!profile.isActive || profile.userId !== actor.id ||
          data.isPublished ||
          (old &&
            ((old.authorProfileId === null ? old.authorId !== actor.id : old.authorProfileId !== profile.id) ||
              old.isPublished ||
              !["draft", "rejected"].includes(old.status))))
      )
        throw Error("forbidden");
      const key = youtubeId(data.link)!;
      const priorKey = old && (old.youtubeId || youtubeId(old.link));
      if (old?.firstPublishedAt && priorKey && priorKey !== key)
        throw Error("published_identity");
      const legacy = await tx
        .select({ id: videos.id, link: videos.link })
        .from(videos)
        .where(isNull(videos.youtubeId));
      if (legacy.some((row) => row.id !== id && youtubeId(row.link) === key))
        throw Error("duplicate");
      const first =
        data.isPublished &&
        !old?.firstPublishedAt &&
        !old?.isPublished &&
        old?.status !== "published";
      const fields = {
        ...data,
        youtubeId: key,
        authorId: profile.userId,
        imageUrl: change?.cover.kind === "remove" ? null : uploaded,
        link: watchUrl(key),
        rejectionReason: preserve ? old.rejectionReason : null,
        status: preserve ? old.status : change?.intent === "submit" ? ("pending" as const)
          : data.isPublished ? ("published" as const) : ("draft" as const),
        firstPublishedAt: first ? new Date() : undefined,
      };
      const [saved] = videoId
        ? await tx
            .update(videos)
            .set(fields)
            .where(eq(videos.id, videoId))
            .returning()
        : await tx.insert(videos).values(fields).returning();
      if (change?.intent === "submit") {
        const staff = await tx.select({ id: users.id }).from(users).where(eq(users.role,"superadmin"));
        if (staff.length) await tx.insert(notifications).values(staff.map(({id}) => ({
          userId: id, senderId: actor.id, title: "Новый материал на модерацию",
          message: "Спикер " + (profile.displayName || profile.slug) + " отправил видео на проверку.",
          link: "/dashboard/moderation", type: "system" as const, isRead: false,
        })));
      }
      // Only persist the outbox here. Publication never starts a worker.
      if (first) await enqueueVideo(tx, actor.id, saved.id, data.title);
      return { id: saved.id };
    });
  } catch (e) {
    if (uploaded) {
      const linked = await reconcileUpload(uploaded);
      if (linked) {
        refreshMedia();
        return { success: true as const, id: linked.id };
      }
    }
    let error =
      "Не удалось сохранить урок. Проверьте данные и повторите попытку.";
    if (e instanceof Error) {
      if (
        e.message === "duplicate" ||
        (e.cause as { code?: string })?.code === "23505"
      )
        error = "Урок с этим видео уже существует.";
      if (e.message === "published_identity")
        error =
          "У опубликованного урока нельзя заменить видео. Создайте новый урок.";
      if (e.message === "inactive")
        error = "Для публикации выберите активного автора.";
      if (e.message === "stale")
        return { success: false as const, conflict: true, error: "Урок изменён. Откройте актуальную версию перед сохранением." };
      if (e.message === "changed")
        error = "Урок уже рассмотрен. Обновите страницу.";
      if (e.message === "forbidden") error = "Нет доступа к этому уроку.";
    }
    return { success: false as const, error };
  }
  refreshMedia();
  return { success: true as const, id: result.id };
}
