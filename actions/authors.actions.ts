"use server";
import { db } from "@/lib/db";
import {
  users,
  authorProfiles as profiles,
  authorSlugAliases as aliases,
  videos,
} from "@/lib/db/schema";
import { and, eq, sql, desc, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireCommunityUser } from "@/lib/community/server";
import { authorInput } from "@/lib/media";
import {
  refreshMedia,
  requireMediaAdmin,
  lockAdmin,
  lockedActor,
} from "@/lib/media-write";
import { randomUUID } from "node:crypto";
import { z } from "zod";
// Простая функция для перевода русских имен в английскую ссылку (транслитерация)
const transliterate = (text: string) => {
  const cyrillicToLatin: Record<string, string> = {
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
    ц: "c",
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

  return text
    .toLowerCase()
    .split("")
    .map((char) => cyrillicToLatin[char] || char)
    .join("")
    .replace(/[^a-z0-9]/g, "-") // Заменяем пробелы и спецсимволы на дефисы
    .replace(/-+/g, "-") // Убираем двойные дефисы
    .replace(/^-|-$/g, ""); // Убираем дефисы по краям
};

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function reserveSlug(
  tx: Transaction,
  name: string,
  requested?: string,
  current?: typeof profiles.$inferSelect,
) {
  // Serialize canonical and historical URL reservations, including legacy account creation.
  await tx.execute(sql`select pg_advisory_xact_lock(63199001)`);
  const slug =
    requested ||
    current?.slug ||
    (transliterate(name).slice(0, 89).replace(/-+$/, "") || "author") +
      "-" +
      randomUUID().slice(0, 8);
  if (current?.slug === slug) return slug;
  const [alias] = await tx.select().from(aliases).where(eq(aliases.slug, slug));
  if (alias && alias.profileId !== current?.id) throw Error("slug");
  if (alias) await tx.delete(aliases).where(eq(aliases.slug, slug));
  if (current)
    await tx
      .insert(aliases)
      .values({ slug: current.slug, profileId: current.id });
  return slug;
}

async function provision(tx: Transaction, target: typeof users.$inferSelect) {
  const [existing] = await tx
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.userId, target.id));
  if (existing) return;
  const name = [target.firstName, target.lastName].filter(Boolean).join(" ");
  const slug = await reserveSlug(tx, name);
  await tx.insert(profiles).values({ userId: target.id, slug });
}

// Existing explicit role command. Merely linking an account in saveAuthor never grants a role.
export async function makeUserAuthor(targetUserId: string) {
  const actor = await requireMediaAdmin();
  await db.transaction(async (tx) => {
    await lockAdmin(tx, actor.id);
    const [target] = await tx
      .select()
      .from(users)
      .where(eq(users.id, targetUserId))
      .for("update");
    if (
      !target ||
      target.identityDisabledAt ||
      !["client", "author"].includes(target.role)
    )
      throw Error("Нельзя изменить роль этого пользователя");
    await tx
      .update(users)
      .set({ role: "author" })
      .where(eq(users.id, target.id));
    await provision(tx, target);
  });
  refreshMedia();
  revalidatePath("/dashboard/users");
  return { success: true };
}

export async function createProfile(userId: string) {
  const actor = await requireCommunityUser(userId);
  if (actor.role !== "author") throw Error("Нет доступа");
  await db.transaction(async (tx) => {
    const [target] = await tx
      .select()
      .from(users)
      .where(eq(users.id, actor.id))
      .for("update");
    if (target?.role !== "author" || target.identityDisabledAt)
      throw Error("Нет доступа");
    await provision(tx, target);
  });
}

export async function getAdminAuthorsList() {
  await requireMediaAdmin();
  return db
    .select({
      profile: profiles,
      available: sql<boolean>`(author_profiles.user_id is null or (users.id is not null and users.identity_disabled_at is null))`,
      first: users.firstName,
      last: users.lastName,
      image: users.imageUrl,
      videosCount: sql<number>`(select count(*)::int from videos v where v.author_profile_id=author_profiles.id)`,
      articlesCount: sql<number>`(select count(*)::int from news n where n.author_id=author_profiles.user_id)`,
    })
    .from(profiles)
    .leftJoin(users, eq(users.id, profiles.userId))
    .orderBy(desc(profiles.createdAt));
}

export async function authorCandidates() {
  await requireMediaAdmin();
  return db
    .select({ id: users.id, first: users.firstName, last: users.lastName })
    .from(users)
    .where(isNull(users.identityDisabledAt))
    .orderBy(users.firstName);
}

export async function saveAuthor(raw: unknown) {
  const actor = await requireMediaAdmin();
  const parsed = authorInput.safeParse(raw);
  if (!parsed.success)
    return {
      success: false as const,
      error: "Проверьте имя, адрес страницы и ссылки HTTPS.",
    };
  const { id, userId, slug: requested, ...fields } = parsed.data;
  try {
    const saved = await db.transaction(async (tx) => {
      await lockAdmin(tx, actor.id);
      const [existing] = id
        ? await tx
            .select()
            .from(profiles)
            .where(eq(profiles.id, id))
            .for("update")
        : [];
      if (id && !existing) throw Error("missing");
      if (
        existing?.userId &&
        userId !== undefined &&
        userId !== existing.userId
      )
        throw Error("owner");
      const owner = existing?.userId ?? userId ?? null;
      if (owner) {
        const [target] = await tx
          .select()
          .from(users)
          .where(eq(users.id, owner))
          .for("share");
        if (
          !target ||
          (target.identityDisabledAt && (!existing?.userId || fields.isActive))
        )
          throw Error("owner");
      }
      const slug = await reserveSlug(
        tx,
        fields.displayName,
        requested,
        existing,
      );
      const values = { ...fields, userId: owner, slug };
      const returning = { id: profiles.id, slug: profiles.slug };
      const [row] = id
        ? await tx
            .update(profiles)
            .set({ ...values, updatedAt: new Date() })
            .where(eq(profiles.id, id))
            .returning(returning)
        : await tx.insert(profiles).values(values).returning(returning);
      if (existing && !existing.userId && owner) {
        await tx
          .update(videos)
          .set({ authorId: owner })
          .where(
            and(
              eq(videos.authorProfileId, existing.id),
              isNull(videos.authorId),
            ),
          );
      }
      return row;
    });
    refreshMedia();
    return { success: true as const, ...saved };
  } catch (e) {
    const cause = e instanceof Error ? (e.cause as { code?: string }) : null;
    const duplicate =
      cause?.code === "23505" || (e instanceof Error && e.message === "slug");
    return {
      success: false as const,
      error: duplicate
        ? "Адрес страницы или аккаунт уже используется другим автором."
        : "Не удалось сохранить профиль. Проверьте привязку аккаунта и повторите попытку.",
    };
  }
}

export async function deleteAuthorProfile(id: string) {
  const actor = await requireMediaAdmin();
  try {
    await db.transaction(async (tx) => {
      await lockAdmin(tx, actor.id);
      const [profile] = await tx
        .select()
        .from(profiles)
        .where(eq(profiles.id, z.string().uuid().parse(id)))
        .for("update");
      if (!profile) throw Error("missing");
      if (profile.userId) throw Error("owner");
      const [linkedVideo] = await tx
        .select({ id: videos.id })
        .from(videos)
        .where(eq(videos.authorProfileId, id))
        .limit(1);
      if (linkedVideo) throw Error("linked");
      await tx.delete(profiles).where(eq(profiles.id, id));
    });
    refreshMedia();
    return { success: true as const };
  } catch (e) {
    return {
      success: false as const,
      error:
        e instanceof Error && e.message === "owner"
          ? "К профилю привязан аккаунт. Вместо удаления скройте профиль."
          : "Не удалось удалить профиль. Проверьте связанные уроки и статьи.",
    };
  }
}
