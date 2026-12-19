"use server";

import { reportReadFailure } from "@/lib/public-content";
import { db } from "@/lib/db";
import { news, newsCategories, newsComments } from "@/lib/db/schema";
import { desc, eq, sql, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { isStaff } from "@/lib/community/policy";
import { requireCommunityUser, requireStaff } from "@/lib/community/server";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { validateBroadcastImage } from "@/lib/telegram/broadcast-image";
import { storageOptions } from "@/lib/media/storage-options";
import { z } from "zod";

// --- УТИЛИТА ТРАНСЛИТЕРАЦИИ ---
function transliterate(word: string) {
  const converter: Record<string, string> = {
    а: "a",
    б: "b",
    в: "v",
    г: "g",
    д: "d",
    е: "e",
    ё: "e",
    ж: "zh",
    з: "z",
    и: "i",
    й: "y",
    к: "k",
    л: "l",
    м: "m",
    н: "n",
    о: "o",
    п: "p",
    р: "r",
    с: "s",
    т: "t",
    у: "u",
    ф: "f",
    х: "h",
    ц: "ts",
    ч: "ch",
    ш: "sh",
    щ: "sch",
    ь: "",
    ы: "y",
    ъ: "",
    э: "e",
    ю: "yu",
    я: "ya",
  };
  return word
    .toLowerCase()
    .split("")
    .map((char) => converter[char] || char)
    .join("");
}

const published = and(eq(news.isPublished, true), eq(news.status, "published"));
async function newsAuthor() {
  const actor = await requireCommunityUser();
  if (!isStaff(actor) && actor.role !== "author")
    throw Error("Нет доступа к публикации");
  return actor;
}

// 1. Получение новостей для Админки
export async function getAdminNews() {
  await requireStaff();
  return await db.query.news.findMany({ orderBy: [desc(news.createdAt)] });
}

// 2. Создание новости (С ПОДДЕРЖКОЙ АВТОРА И СТАТУСОВ)
export async function createNews(data: {
  title: string;
  content: string;
  imageUrl?: string;
  isPublished?: boolean; // Сделали опциональным
  isPinned: boolean;
  targetAuthorId?: string | null;
  categoryId?: string | null;
  status?: "draft" | "pending" | "published" | "rejected"; // <-- НОВОЕ ПОЛЕ
}) {
  try {
    const actor = await newsAuthor();
    const slug = `${transliterate(data.title).replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;

    // Определяем статус: если передан явно - берем его, иначе смотрим на isPublished
    const finalStatus = !isStaff(actor)
      ? "draft"
      : z
          .enum(["draft", "pending", "published", "rejected"])
          .parse(
            data.status ?? (data.isPublished === true ? "published" : "draft"),
          );

    await db.insert(news).values({
      title: data.title,
      content: data.content,
      imageUrl: data.imageUrl,
      isPublished: finalStatus === "published", // Синхронизируем старое поле с новым статусом
      isPinned: isStaff(actor) && data.isPinned === true,
      categoryId: data.categoryId,
      authorId: (isStaff(actor) && data.targetAuthorId) || actor.id,
      status: finalStatus, // <-- СОХРАНЯЕМ СТАТУС
      slug,
    });

    revalidatePath("/authors/[slug]", "page");
    revalidatePath("/dashboard/news");
    revalidatePath("/news");
    revalidatePath("/dashboard/author-profile");
    return { success: true };
  } catch {
    return { success: false, error: "Не удалось сохранить новость" };
  }
}

// Keep the ownership check in the mutation itself, even if a row is reassigned.
function ownedArticle(
  id: string,
  actor: Awaited<ReturnType<typeof newsAuthor>>,
) {
  return and(
    eq(news.id, id),
    isStaff(actor) ? undefined : eq(news.authorId, actor.id),
  );
}

export async function updateNews(
  id: string,
  data: {
    title: string;
    content: string;
    imageUrl?: string;
    isPublished: boolean;
    isPinned: boolean;
    targetAuthorId?: string | null;
    categoryId?: string | null;
  },
) {
  try {
    const actor = await newsAuthor();
    const staff = isStaff(actor);
    const publish = staff && data.isPublished === true;
    const updated = await db
      .update(news)
      .set({
        title: data.title,
        content: data.content,
        imageUrl: data.imageUrl,
        categoryId: data.categoryId,
        isPublished: publish,
        status: publish ? "published" : "draft",
        isPinned: staff && data.isPinned === true,
        ...(staff && data.targetAuthorId
          ? { authorId: data.targetAuthorId }
          : {}),
        updatedAt: new Date(),
      })
      .where(ownedArticle(id, actor))
      .returning({ id: news.id });
    if (!updated.length) return { success: false, error: "Материал не найден" };
    revalidatePath("/authors/[slug]", "page");
    revalidatePath("/dashboard/news");
    revalidatePath("/news");
    return { success: true };
  } catch {
    return { success: false, error: "Не удалось обновить новость" };
  }
}

// 🔥 ОБНОВЛЕННАЯ ФУНКЦИЯ DELETE
export async function deleteNews(id: string) {
  try {
    const actor = await newsAuthor();
    const [removed] = await db
      .delete(news)
      .where(ownedArticle(id, actor))
      .returning({ id: news.id });
    if (!removed) return { success: false, error: "Нет доступа к этой статье" };
    revalidatePath("/authors/[slug]", "page");
    revalidatePath("/dashboard/news");
    revalidatePath("/news");
    return { success: true };
  } catch {
    return { success: false, error: "Ошибка при удалении" };
  }
}

export async function getPublicNews(categorySlug?: string) {
  let condition = published;
  if (categorySlug) {
    const cat = await db.query.newsCategories.findFirst({
      where: eq(newsCategories.slug, categorySlug),
    });
    if (cat) condition = and(condition, eq(news.categoryId, cat.id));
  }
  return await db.query.news.findMany({
    columns: { authorId: false, rejectionReason: false },
    where: condition,
    orderBy: [desc(news.isPinned), desc(news.createdAt)],
  });
}

// actions/news.ts

export async function uploadImageAction(formData: FormData) {
  await newsAuthor();
  const file = formData.get("file");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!(file instanceof File) || !file.size || file.size > 1024 * 1024)
    return { success: false, error: "Выберите изображение до 1 МБ" };
  if (!url || !key) return { success: false, error: "Хранилище временно недоступно" };
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const extension = validateBroadcastImage(bytes, file.type);
    const storage = createClient(url, key, storageOptions(url, key)).storage.from("images");
    const filePath = "news/" + randomUUID() + "." + extension;
    const { error } = await storage.upload(filePath, bytes, { contentType: file.type, upsert: false });
    if (error) return { success: false, error: "Не удалось загрузить изображение" };
    return { success: true, url: storage.getPublicUrl(filePath).data.publicUrl };
  } catch {
    return { success: false, error: "Проверьте изображение или попробуйте позже" };
  }
}

// 1. Получить статью по Slug
export async function getNewsBySlug(slug: string) {
  try {
    await db
      .update(news)
      .set({ views: sql`${news.views} + 1` })
      .where(and(eq(news.slug, slug), published));

    const article = await db.query.news.findFirst({
      where: and(eq(news.slug, slug), published),
      columns: { authorId: false, rejectionReason: false },
      with: {
        comments: {
          with: {
            user: {
              columns: {
                id: true,
                firstName: true,
                lastName: true,
                imageUrl: true,
              },
            },
          },
          orderBy: [desc(newsComments.createdAt)],
        },
        // 🔥 ДОБАВЛЯЕМ ЭТУ СТРОКУ, ЧТОБЫ ПОДТЯНУТЬ АВТОРА
        author: {
          columns: {
            id: true,
            firstName: true,
            lastName: true,
            imageUrl: true,
            identityDisabledAt: true,
          },
          with: { authorProfile: { columns: { slug: true, isActive: true } } },
        },
      },
    });

    if (!article?.author) return article;
    const { identityDisabledAt, ...author } = article.author;
    return {
      ...article,
      author:
        identityDisabledAt ||
        (author.authorProfile && !author.authorProfile.isActive)
          ? null
          : author,
    };
  } catch (error) {
    reportReadFailure("article", error);
    return null;
  }
}

export async function addNewsComment(
  newsId: string,
  userId: string,
  content: string,
) {
  const actor = await requireCommunityUser(userId);
  const article = await db.query.news.findFirst({
    columns: { id: true },
    where: and(eq(news.id, newsId), published),
  });
  if (!article) throw Error("Статья недоступна");
  await db.insert(newsComments).values({ newsId, userId: actor.id, content });
  revalidatePath(`/news/${newsId}`);
  return { success: true };
}

export async function deleteNewsComment(id: string) {
  const actor = await requireCommunityUser();
  const [removed] = await db
    .delete(newsComments)
    .where(
      and(
        eq(newsComments.id, id),
        isStaff(actor) ? undefined : eq(newsComments.userId, actor.id),
      ),
    )
    .returning({ id: newsComments.id });
  if (!removed) throw Error("Нет доступа");
  revalidatePath(`/news`);
  return { success: true };
}

export async function getNavbarNewsData() {
  const latestArticle = await db.query.news.findFirst({
    columns: { title: true, imageUrl: true, slug: true },
    where: published,
    orderBy: [desc(news.createdAt)],
  });
  const categories = await db.query.newsCategories.findMany({
    limit: 4,
    orderBy: [desc(newsCategories.updatedAt)],
  });
  return { latestArticle, categories };
}

export async function getNewsCategories() {
  return await db.query.newsCategories.findMany({
    orderBy: [desc(newsCategories.updatedAt)],
  });
}

export async function createNewsCategory(data: {
  name: string;
  description?: string;
  icon?: string;
}) {
  await requireStaff();
  await db.insert(newsCategories).values({
    ...data,
    slug: transliterate(data.name).replace(/[^a-z0-9]+/g, "-"),
  });
  revalidatePath("/dashboard/news");
  return { success: true };
}

export async function deleteNewsCategory(id: string) {
  await requireStaff();
  await db.delete(newsCategories).where(eq(newsCategories.id, id));
  revalidatePath("/dashboard/news");
  return { success: true };
}
