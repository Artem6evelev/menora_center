// app/actions/moderation.actions.ts
"use server";

import { videoColumns } from "@/lib/media/video-access";
import { refreshMedia, writeVideo } from "@/lib/media-write";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import {
  news,
  videos,
  users,
  notifications,
  authorProfiles,
} from "@/lib/db/schema";
import { z } from "zod";
import { eq, desc, and, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { isStaff } from "@/lib/community/policy";
import { requireCommunityUser, requireStaff } from "@/lib/community/server";

function ownedProfile(userId: string) {
  return sql`((${videos.authorProfileId} is null and ${videos.authorId}=${userId})
    or exists (select 1 from author_profiles p where p.id=${videos.authorProfileId} and p.user_id=${userId}))`;
}
function validContent(id: string, type: string) {
  return (
    z.string().uuid().safeParse(id).success &&
    (type === "video" || type === "news")
  );
}

async function requireAuthor(userId: string) {
  const actor = await requireCommunityUser(userId);
  if (actor.role !== "author" && !isStaff(actor)) throw Error("Нет доступа");
}
// 1. Получение контента автора (для Кабинета Автора)
export async function getAuthorContent(authorUserId: string) {
  await requireAuthor(authorUserId);
  const authorNews = await db.query.news.findMany({
    where: eq(news.authorId, authorUserId),
    orderBy: [desc(news.createdAt)],
  });

  const authorVideos = await db.select(videoColumns).from(videos)
    .where(ownedProfile(authorUserId)).orderBy(desc(videos.createdAt));

  return { articles: authorNews, videos: authorVideos };
}

export async function submitForReview(id: string, type: "news" | "video", revision?: string) {
  const { userId } = await auth();
  if (!userId) throw new Error("Не авторизован");
  await requireAuthor(userId);

  const table = type === "news" ? news : videos;

  if (!validContent(id, type)) throw Error("Не удалось проверить материал");
  // 1. Меняем статус на "pending"
  const updated = await db
    .update(table)
    .set({
      status: "pending",
      rejectionReason: null,
      isPublished: false,
    })
    .where(
      and(
        eq(table.id, id),
        eq(table.authorId, userId),
        eq(table.isPublished, false),
        inArray(table.status, ["draft", "rejected"]),
        type === "video" ? ownedProfile(userId) : undefined,
        type === "video" && revision !== undefined ? eq(videoColumns.revision, revision) : undefined,
      ),
    )
    .returning({ id: table.id });
  if (!updated.length) throw new Error("Нет доступа");

  // 2. Ищем суперадмина (или админов), чтобы отправить им уведомление
  const adminUsers = await db
    .select()
    .from(users)
    .where(eq(users.role, "superadmin"));

  const currentUser = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });
  const authorName =
    `${currentUser?.firstName || ""} ${currentUser?.lastName || ""}`.trim();

  // 3. Создаем уведомление для каждого суперадмина
  if (adminUsers.length > 0) {
    const notificationsToInsert = adminUsers.map((admin) => ({
      userId: admin.id,
      senderId: userId,
      title: "Новый материал на модерацию",
      message: `Спикер ${authorName} отправил ${type === "news" ? "статью" : "видео"} на проверку.`,
      link: "/dashboard/moderation",
      type: "system",
      isRead: false,
    }));

    await db.insert(notifications).values(notificationsToInsert);
  }

  revalidatePath("/dashboard/author-profile");
  revalidatePath("/dashboard/moderation"); // Обновляем страницу модерации
  return { success: true };
}

// 3. Получение всего контента, ожидающего проверку (Для Суперадмина)
export async function getPendingContent() {
  await requireStaff();
  const pendingNews = await db.query.news.findMany({
    where: eq(news.status, "pending"),
    with: {
      author: { columns: { firstName: true, lastName: true, imageUrl: true } },
    },
    orderBy: [desc(news.createdAt)],
  });

  const pendingVideos = await db.query.videos.findMany({
    where: eq(videos.status, "pending"),
    with: {
      author: { columns: { firstName: true, lastName: true, imageUrl: true } },
      lecturer: { columns: { displayName: true } },
    },
    orderBy: [desc(videos.createdAt)],
  });

  return {
    articles: pendingNews,
    videos: pendingVideos.map(({ lecturer, ...item }) => ({
      ...item,
      speaker:
        lecturer?.displayName ||
        [item.author?.firstName, item.author?.lastName]
          .filter(Boolean)
          .join(" ") ||
        null,
    })),
  };
}

// 4. Решение Суперадмина (Одобрить или Отклонить)
export async function moderateContent(
  id: string,
  type: "news" | "video",
  action: "approve" | "reject",
  comment?: string,
) {
  const { userId } = await auth();
  if (!userId) throw new Error("Не авторизован");
  await requireStaff();
  if (
    !validContent(id, type) ||
    !["approve", "reject"].includes(action) ||
    (comment !== undefined &&
      (typeof comment !== "string" || comment.length > 5000))
  ) {
    return { success: false as const, error: "Проверьте данные решения." };
  }
  if (type === "video" && action === "approve")
    return writeVideo(userId, id, "approve");
  const table = type === "news" ? news : videos;
  const updated = await db
    .update(table)
    .set(
      action === "approve"
        ? { status: "published", isPublished: true, rejectionReason: null }
        : { status: "rejected", isPublished: false, rejectionReason: comment },
    )
    .where(
      and(
        eq(table.id, id),
        eq(table.status, "pending"),
        eq(table.isPublished, false),
      ),
    )
    .returning({ id: table.id });
  if (!updated.length)
    return { success: false as const, error: "Материал уже рассмотрен." };
  refreshMedia();
  return { success: true as const };
}

export async function authorCreateVideo(
  title: string,
  link: string,
  category: string,
  id?: string,
  description?: string,
) {
  const { userId } = await auth();
  if (!userId) throw new Error("Не авторизован");
  await requireAuthor(userId);

  const [profile] = await db
    .select({ id: authorProfiles.id })
    .from(authorProfiles)
    .where(eq(authorProfiles.userId, userId));
  if (!profile)
    return { success: false as const, error: "Профиль автора недоступен." };
  return writeVideo(
    userId,
    {
      id,
      title,
      link,
      category,
      description,
      authorProfileId: profile.id,
      isPublished: false,
    },
    "author",
  );
}

export async function authorDeleteContent(id: string, type: "news" | "video") {
  const { userId } = await auth();
  if (!userId) throw new Error("Не авторизован");
  await requireAuthor(userId);

  try {
    const table = type === "news" ? news : videos;
    if (!validContent(id, type)) throw Error("invalid");
    const removed = await db
      .delete(table)
      .where(
        and(
          eq(table.id, id),
          eq(table.authorId, userId),
          type === "video"
            ? and(
                ownedProfile(userId),
                eq(videos.isPublished, false),
                isNull(videos.firstPublishedAt),
                inArray(videos.status, ["draft", "rejected"]),
                sql`not exists (select 1 from telegram_broadcasts c where c.video_id=${videos.id})`,
              )
            : undefined,
        ),
      )
      .returning({ id: table.id });
    if (!removed.length) throw Error("missing");
    refreshMedia();
    return { success: true };
  } catch {
    return { success: false, error: "Ошибка удаления" };
  }
}

export async function getPendingCount() {
  await requireStaff();
  const [counts] = await db
    .select({
      count: sql<number>`(
    (select count(*) from news where status='pending') +
    (select count(*) from videos where status='pending')
  )::int`,
    })
    .from(sql`(select 1) as counts`);
  return counts.count;
}
