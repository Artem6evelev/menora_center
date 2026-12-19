// app/actions/author-profile.actions.ts
"use server";

import { isStaff } from "@/lib/community/policy";
import { requirePrivateScope } from "@/lib/community/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { authorProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { refreshMedia, lockedActor } from "@/lib/media-write";
import { authorLinks } from "@/lib/media";

export async function updateAuthorProfile(data: unknown) {
  const { userId } = await auth();
  if (!userId) throw new Error("Не авторизован");
  const actor = await requirePrivateScope(userId);
  if (actor.role !== "author" && !isStaff(actor)) throw Error("Нет доступа");

  try {
    await db.transaction(async (tx) => {
      const current = await lockedActor(tx, userId);
      if (current.role !== "author" && !isStaff(current))
        throw Error("forbidden");
      const [row] = await tx
        .update(authorProfiles)
        .set({ ...authorLinks.strict().parse(data), updatedAt: new Date() })
        .where(eq(authorProfiles.userId, userId))
        .returning({ id: authorProfiles.id });
      if (!row) throw Error("missing");
    });
    refreshMedia();
    return { success: true };
  } catch {
    return { success: false, error: "Проверьте поля и ссылки https" };
  }
}
