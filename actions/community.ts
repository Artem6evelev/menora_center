"use server";
import { CommunityError, communityErrorMessage } from "@/lib/community/errors";

import { z } from "zod";
import { after } from "next/server";
import { sendCommunityWelcome } from "@/lib/community/welcome";
import { auth, currentUser } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { interestVisitor } from "@/lib/events/http";
import { linkVisitorInterests } from "@/lib/events/interests";
import { recordRegistrationStop, writeCommunityProfile } from "@/lib/community/profile-write";
import { hasFilterProfile } from "@/lib/community/policy";

export async function saveResourceChoice(targetId: string, raw: unknown) {
  try {
    const {userId} = await auth();
    if (!userId || targetId !== userId) throw new CommunityError("Войдите в свой аккаунт");
    const owner = await db.transaction(tx => recordRegistrationStop(tx, userId, raw));
    revalidatePath("/dashboard", "layout");
    return { stopped: true as const, revision: owner.filterRevision };
  } catch (error) {
    return { stopped: false as const, message: communityErrorMessage(error, "Не удалось сохранить ответ. Обновите страницу.") };
  }
}

export async function saveCommunityProfile(targetId: string, raw: unknown) {
  try {
    const { userId } = await auth();
    if (!userId || targetId !== userId) return { success: false as const, message: "Войдите в свой аккаунт" };
    const identity = await currentUser();
    if (!identity || identity.id !== userId) throw new CommunityError("Повторите вход в аккаунт");
    const visitor = await interestVisitor();
    const result = await db.transaction(async tx => {
      const saved = await writeCommunityProfile(tx, identity, raw);
      if (visitor.hash) { const [canonical] = await tx.select().from(users).where(eq(users.id, userId)); await linkVisitorInterests(tx, visitor.hash, canonical); }
      return saved;
    });
    if (result.welcome) after(() => sendCommunityWelcome(result.email, identity.firstName || ""));
    revalidatePath("/", "layout"); revalidatePath("/dashboard", "layout");
    return { success: true as const, revision: result.revision, access: result.access, redirectTo: result.redirectTo };
  } catch (error) {
    return { success: false as const, message: communityErrorMessage(error, "Не удалось сохранить анкету. Попробуйте ещё раз.") };
  }
}

/** Existing combined answers can clarify one fact without resubmitting a full questionnaire. */
export async function saveGiyurStage(raw: unknown) {
  try {
    const { userId } = await auth();
    if (!userId) throw new CommunityError("Войдите в свой аккаунт");
    const input = z.object({ stage: z.enum(["advanced", "completed"]), expectedRevision: z.number().int().nonnegative() }).strict().parse(raw);
    const revision = await db.transaction(async tx => {
      const [profile] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
      if (!hasFilterProfile(profile) || !profile || profile.affiliation !== "giyur" || profile.gender !== "female") throw new CommunityError("Уточнение доступно для женского профиля с выбранным гиюром");
      if (profile.filterRevision !== input.expectedRevision) throw new CommunityError("Профиль уже изменён. Обновите страницу.");
      const revision = profile.filterRevision + 1;
      await tx.update(users).set({ giyurStage: input.stage, filterRevision: revision }).where(eq(users.id, userId));
      return revision;
    });
    revalidatePath("/", "layout"); revalidatePath("/dashboard", "layout");
    return { success: true as const, revision };
  } catch (error) { return { success: false as const, message: communityErrorMessage(error, "Не удалось сохранить уточнение") }; }
}
