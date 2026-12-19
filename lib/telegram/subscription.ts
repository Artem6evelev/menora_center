import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { telegramContacts, eventInterests } from "@/lib/db/schema";
import type { MiniAppTransaction, MiniAppUser } from "./miniapp-user";
import { MiniAppAuthError } from "./miniapp-errors";
export async function miniAppSubscription(
  tx: MiniAppTransaction,
  user: MiniAppUser,
  raw?: unknown,
) {
  const query = tx
    .select()
    .from(telegramContacts)
    .where(
      and(
        eq(telegramContacts.userId, user.id),
        eq(telegramContacts.isPrimary, true),
      ),
    );
  const [contact] = await (raw === undefined ? query : query.for("update"));
  if (!contact) throw new MiniAppAuthError(409, "account_unavailable");
  if (raw !== undefined) {
    const input = z.object({ subscribed: z.boolean(),videoNotifications:z.boolean().optional() }).strict().safeParse(raw);
    if (!input.success) throw new MiniAppAuthError(400, "malformed_request");
    const now = new Date(),
      status = input.data.subscribed ? "subscribed" : "unsubscribed";
    // A known transport block cannot be cleared just by opening Mini App.
    const blocked = !!contact.blockedAt || contact.marketingStatus === "blocked";
    const values = {
      videoNotifications: input.data.subscribed && !blocked && (input.data.videoNotifications ?? (contact.marketingStatus === "subscribed" && contact.videoNotifications)),
      marketingStatus:
        blocked ? "blocked" : status,
      updatedAt: now,
      ...(input.data.subscribed
        ? { marketingOptInAt: now }
        : { unsubscribedAt: now }),
    };
    await tx
      .update(telegramContacts)
      .set(values)
      .where(eq(telegramContacts.id, contact.id));
    if (!input.data.subscribed) await tx.update(eventInterests).set({ invitationConsent: false, invitationWithdrawnAt: now }).where(eq(eventInterests.userId, user.id));
    return { videoNotifications:values.videoNotifications,status: values.marketingStatus, broadcastPolicy: "all_reachable" as const };
  }
  return { videoNotifications:contact.videoNotifications,status: contact.marketingStatus, broadcastPolicy: "all_reachable" as const };
}
