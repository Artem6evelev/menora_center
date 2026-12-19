import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  users,
  events,
  telegramContacts,
  telegramBroadcasts as broadcasts,
  telegramBroadcastDeliveries as deliveries,
} from "@/lib/db/schema";
import { deliverVideo } from "./video-notifications";
import { isStaff } from "@/lib/community/policy";
import { isPublicEvent } from "@/lib/events/eligibility";
import {
  BROADCAST_CAPTION_LIMIT,
  isBroadcastImageUrl,
} from "./broadcast-content";
import { telegramDeliveryAvailable } from "./delivery";
import { CommunityError } from "@/lib/community/errors";
import { audienceSelection, audienceWhere, primaryContact } from "./audience";
import type { MiniAppTransaction } from "./miniapp-user";
import { telegramApi, TelegramApiError } from "./bot-api";
import { telegramAppUrl, telegramLog } from "./safety";
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_key, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.keys(item)
            .sort()
            .map((key) => [key, item[key]]),
        )
      : item,
  );
export const broadcastContentInput = z
  .object({
    message: z.string().trim().min(1).max(3500),
    imageUrl: z.string().url().max(2048).optional(),
    selection: audienceSelection,
    eventId: z.string().min(1).max(150).optional(),
    buttonLabel: z.string().trim().min(1).max(60).optional(),
  })
  .strict();
export const broadcastInput = broadcastContentInput
  .extend({ requestKey: z.string().uuid() })
  .strict();
export async function validateBroadcastContent(
  tx: MiniAppTransaction,
  raw: unknown,
) {
  const body = broadcastContentInput.parse(raw);
  if (
    body.imageUrl &&
    (!isBroadcastImageUrl(
      body.imageUrl,
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    ) ||
      body.message.length > BROADCAST_CAPTION_LIMIT)
  )
    throw new CommunityError(
      body.message.length > BROADCAST_CAPTION_LIMIT
        ? "С картинкой можно отправить до 1024 символов. Сократите текст или уберите картинку"
        : "Загрузите изображение через форму рассылки или выберите афишу мероприятия",
    );
  let event: typeof events.$inferSelect | undefined;
  if (body.eventId) {
    [event] = await tx.select().from(events).where(eq(events.id, body.eventId));
    if (!isPublicEvent(event))
      throw new CommunityError(
        "Мероприятие недоступно для записи. Выберите опубликованное событие с открытой записью",
      );
  }
  return { body, event };
}
export async function broadcastRecipients(
  tx: MiniAppTransaction,
  raw: unknown,
) {
  const selection = audienceSelection.parse(raw);
  const rows = await tx
    .select({ id: telegramContacts.id })
    .from(users)
    .innerJoin(telegramContacts, primaryContact)
    .where(audienceWhere(selection.filters, selection, true))
    .orderBy(telegramContacts.id)
    .limit(5001);
  if (rows.length > 5000)
    throw new CommunityError(
      "Разделите аудиторию: максимум 5000 получателей на рассылку",
    );
  return rows;
}
export async function enqueueBroadcast(
  tx: MiniAppTransaction,
  actorId: string,
  raw: unknown,
) {
  const parsed = broadcastInput.parse(raw),
    [actor] = await tx
      .select()
      .from(users)
      .where(eq(users.id, actorId))
      .for("update");
  if (!isStaff(actor))
    throw new CommunityError("Недостаточно прав");
  const { requestKey, ...content } = parsed;
  const body = content;
  const [existing] = await tx
    .select()
    .from(broadcasts)
    .where(eq(broadcasts.requestKey, requestKey));
  if (existing) {
    if (
      existing.createdBy !== actorId ||
      existing.message !== body.message ||
      existing.imageUrl !== (body.imageUrl ?? null) ||
      canonical(existing.audience) !== canonical(body.selection) ||
      existing.eventId !== (body.eventId ?? null) ||
      existing.buttonLabel !== (body.buttonLabel ?? null)
    )
      throw new CommunityError("Неверный ключ операции");
    return { id: existing.id, count: existing.recipientCount, duplicate: true };
  }
  await validateBroadcastContent(tx, content);
  const recipients = await broadcastRecipients(tx, body.selection);
  if (!recipients.length)
    throw new CommunityError("Нет получателей с доступным Telegram-чатом");
  const id = randomUUID();
  await tx.insert(broadcasts).values({
    id,
    requestKey,
    createdBy: actorId,
    message: body.message,
    imageUrl: body.imageUrl ?? null,
    eventId: body.eventId ?? null,
    buttonLabel: body.buttonLabel ?? null,
    audience: body.selection,
    recipientCount: recipients.length,
  });
  for (let i = 0; i < recipients.length; i += 250)
    await tx
      .insert(deliveries)
      .values(
        recipients
          .slice(i, i + 250)
          .map((row) => ({ broadcastId: id, contactId: row.id })),
      );
  return { id, count: recipients.length, duplicate: false };
}
type Scope = { kind: "videos" } | { kind: "manual"; id: string };

export const videoWorkerHost = "www.menorah-rishon.com";

function videoStart() {
  const from = process.env.TELEGRAM_VIDEO_START_AT;
  if (!from || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(from)) return null;
  const date = new Date(from);
  return Number.isFinite(date.getTime()) && date.toISOString() === from ? from : null;
}

export function videoWorkerEnabled() {
  return process.env.TELEGRAM_VIDEO_WORKER_MODE === "cron" &&
    videoStart() !== null &&
    !!process.env.VERCEL_PROJECT_ID &&
    process.env.VERCEL_PROJECT_ID === process.env.MENORAH_PRIMARY_PROJECT_ID &&
    process.env.VERCEL === "1" &&
    process.env.VERCEL_ENV === "production" &&
    process.env.VERCEL_PROJECT_PRODUCTION_URL === videoWorkerHost;
}

// A malformed or partially migrated campaign must never become a plain message.
function campaignWhere(scope: Scope) {
  return scope.kind === "videos"
    ? sql`b.video_id is not null and b.audience->>'kind' = 'video_opt_in' and b.created_at >= ${videoStart()}::timestamptz`
    : sql`b.id=${scope.id} and b.video_id is null and b.audience->>'kind' is distinct from 'video_opt_in'`;
}

async function claim(scope: Scope) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(72834021)`);
    const now = new Date();
    const cutoff = new Date(now.getTime() - 120000);
    const eligibleCampaign = sql`${deliveries.broadcastId} in (select b.id from telegram_broadcasts b where ${campaignWhere(scope)})`;
    await tx
      .update(deliveries)
      .set({ status: "unknown", errorClass: "interrupted" })
      .where(
        and(
          eq(deliveries.status, "sending"),
          eligibleCampaign,
          or(isNull(deliveries.claimedAt), lte(deliveries.claimedAt, cutoff)),
        ),
      );
    const [active] = await tx
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(and(eq(deliveries.status, "sending"), gt(deliveries.claimedAt, cutoff)))
      .limit(1);
    if (active) return null;
    const [recent] = await tx
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(gt(deliveries.claimedAt, new Date(now.getTime() - 80)))
      .limit(1);
    if (recent) return null;
    const [row] = await tx
      .select()
      .from(deliveries)
      .where(
        and(
          eq(deliveries.status, "queued"),
          eligibleCampaign,
          lte(deliveries.nextAttemptAt, now),
        ),
      )
      .orderBy(deliveries.nextAttemptAt, deliveries.id)
      .limit(1)
      .for("update");
    if (!row) return null;
    // A manually re-queued terminal row is never a new delivery.
    if (row.attempts >= 5 || row.deliveredAt || ["unknown", "interrupted"].includes(row.errorClass ?? "")) {
      await tx.update(deliveries).set({
        status: row.deliveredAt ? "delivered" :
          ["unknown", "interrupted"].includes(row.errorClass ?? "") ? "unknown" : "failed",
      }).where(eq(deliveries.id, row.id));
      return { skipped: true as const };
    }
    const [contact] = await tx
      .select()
      .from(telegramContacts)
      .where(eq(telegramContacts.id, row.contactId))
      .for("update");
    const [broadcast] = await tx
      .select()
      .from(broadcasts)
      .where(eq(broadcasts.id, row.broadcastId));
    const [user] = contact
      ? await tx.select().from(users).where(eq(users.id, contact.userId))
      : [];
    let permitted =
      !!contact &&
      !!user &&
      !user.identityDisabledAt &&
      telegramDeliveryAvailable(contact) &&
      broadcast?.status === "queued" &&
      (scope.kind === "videos"
        ? !!broadcast.videoId && (broadcast.audience as { kind?: string })?.kind === "video_opt_in"
        : !broadcast.videoId && (broadcast.audience as { kind?: string })?.kind !== "video_opt_in");
    let eventId: string | null = null;
    if (permitted && broadcast.eventId) {
      const [event] = await tx
        .select()
        .from(events)
        .where(eq(events.id, broadcast.eventId));
      permitted = isPublicEvent(event);
      eventId = event?.id ?? null;
    }
    if (!permitted) {
      await tx
        .update(deliveries)
        .set({ status: "skipped", errorClass: "not_eligible" })
        .where(eq(deliveries.id, row.id));
      return { skipped: true as const };
    }
    await tx
      .update(deliveries)
      .set({ status: "sending", claimedAt: now, attempts: row.attempts + 1 })
      .where(eq(deliveries.id, row.id));
    return { skipped: false as const, row, contact, broadcast, eventId };
  });
}
/** At most one in-flight message globally. An uncertain send is never automatically retried. */
export async function drainBroadcasts(scope: Scope) {
  if (scope?.kind === "manual") z.string().uuid().parse(scope.id);
  else if (scope?.kind !== "videos" || !videoWorkerEnabled())
    throw new CommunityError("Автоматическая отправка уроков отключена");
  const counts = { processed: 0, delivered: 0, failed: 0 };
  if (!process.env.TELEGRAM_BOT_TOKEN)
    throw new CommunityError("Telegram не настроен");
  const deadline = Date.now() + 18000;
  for (let i = 0; i < 5 && Date.now() < deadline; i++) {
    const claimed = await claim(scope);
    if (!claimed) break;
    counts.processed++;
    if (claimed.skipped) continue;
    const { row, contact, broadcast, eventId } = claimed;
    // A late response may never requeue a claim already quarantined as unknown.
    const owned = and(
      eq(deliveries.id, row.id),
      eq(deliveries.status, "sending"),
      eq(deliveries.attempts, row.attempts + 1),
    );
    try {
      // Recheck transport availability immediately before outbound HTTP, after durable claim.
      const [fresh] = await db
        .select()
        .from(telegramContacts)
        .where(eq(telegramContacts.id, contact.id));
      if (
        !telegramDeliveryAvailable(fresh) ||
        fresh.telegramChatId !== contact.telegramChatId
      ) {
        await db
          .update(deliveries)
          .set({ status: "skipped", errorClass: "not_eligible" })
          .where(owned);
        await new Promise(resolve=>setTimeout(resolve,85));
        continue;
      }
      // A video campaign can never fall back to a plain marketing send.
      if (!broadcast.videoId && (broadcast.audience as {kind?:string} | null)?.kind === "video_opt_in")
        throw new TelegramApiError("permanent");
      if (broadcast.videoId) {
        if (!await deliverVideo(broadcast.videoId,contact.id,contact.telegramChatId)) {
          await db.update(deliveries).set({status:"skipped",errorClass:"not_eligible"}).where(owned);
          await new Promise(resolve=>setTimeout(resolve,85));
          continue;
        }
      } else {
      const url = new URL(telegramAppUrl());
      if (eventId) url.searchParams.set("event", eventId);
      if (
        broadcast.imageUrl &&
        (!isBroadcastImageUrl(
          broadcast.imageUrl,
          process.env.NEXT_PUBLIC_SUPABASE_URL,
        ) ||
          broadcast.message.length > BROADCAST_CAPTION_LIMIT)
      )
        throw new TelegramApiError("permanent");
      await telegramApi(broadcast.imageUrl ? "sendPhoto" : "sendMessage", {
        chat_id: contact.telegramChatId,
        ...(broadcast.imageUrl
          ? { photo: broadcast.imageUrl, caption: broadcast.message }
          : { text: broadcast.message }),
        ...(eventId
          ? {
              reply_markup: {
                inline_keyboard: [
                  [
                    {
                      text: broadcast.buttonLabel || "Открыть мероприятие",
                      web_app: { url: url.toString() },
                    },
                  ],
                ],
              },
            }
          : {}),
      });
      }
      await db.transaction(async (tx) => {
        await tx
          .update(deliveries)
          .set({
            status: "delivered",
            deliveredAt: new Date(),
            errorClass: null,
          })
          .where(owned);
        await tx
          .update(telegramContacts)
          .set({ lastDeliveryAt: new Date(), lastDeliveryErrorCode: null })
          .where(eq(telegramContacts.id, contact.id));
      });
      counts.delivered++;
    } catch (error) {
      const failure =
          error instanceof TelegramApiError
            ? error
            : new TelegramApiError("unknown"),
        attempt = row.attempts + 1;
      telegramLog("worker",{class:failure.kind,failed:1});
      const retry =
        ["rate_limit", "temporary"].includes(failure.kind) && attempt < 5;
      const wait =
        failure.kind === "rate_limit"
          ? failure.retryAfter
          : Math.min(3600, 30 * 2 ** attempt);
      await db.transaction(async (tx) => {
        await tx
          .update(deliveries)
          .set({
            status: retry
              ? "queued"
              : failure.kind === "unknown"
                ? "unknown"
                : "failed",
            errorClass: failure.kind,
            nextAttemptAt: new Date(Date.now() + wait * 1000),
          })
          .where(owned);
        if (failure.kind === "rate_limit")
          await tx
            .update(deliveries)
            .set({ nextAttemptAt: new Date(Date.now() + wait * 1000) })
            .where(
              and(
                eq(deliveries.status, "queued"),
                lte(
                  deliveries.nextAttemptAt,
                  new Date(Date.now() + wait * 1000),
                ),
              ),
            );
        if (failure.kind === "blocked")
          await tx
            .update(telegramContacts)
            .set({
              marketingStatus: "blocked",
              videoNotifications: false,
              blockedAt: new Date(),
              lastDeliveryErrorCode: "blocked",
            })
            .where(eq(telegramContacts.id, contact.id));
      });
      counts.failed++;
      if (failure.kind === "rate_limit") break;
    }
    await new Promise((resolve) => setTimeout(resolve, 85));
  }
  await db.execute(
    sql`update telegram_broadcasts b set status='completed' where b.status='queued' and ${campaignWhere(scope)} and not exists(select 1 from telegram_broadcast_deliveries d where d.broadcast_id=b.id and d.status in ('queued','sending'))`,
  );
  telegramLog("worker", counts);
  return counts;
}
// Keep the outer reference qualified: Drizzle strips Column qualifiers in a single-table projection.
const broadcastReference = sql`${sql.identifier("telegram_broadcasts")}.${sql.identifier("id")}`;
const deliveryCount = (status: string) =>
  sql<number>`(select count(*)::integer from telegram_broadcast_deliveries d where d.broadcast_id=${broadcastReference} and d.status=${status})`;
export const progressFields = {
  id: broadcasts.id,
  isVideo: sql<boolean>`(${broadcasts.videoId} is not null or coalesce(${broadcasts.audience}->>'kind'='video_opt_in', false))`,
  status: broadcasts.status,
  count: broadcasts.recipientCount,
  createdAt: broadcasts.createdAt,
  message: sql<string>`left(${broadcasts.message},120)`,
  delivered: deliveryCount("delivered"),
  queued: deliveryCount("queued"),
  sending: deliveryCount("sending"),
  failed: deliveryCount("failed"),
  unknown: deliveryCount("unknown"),
  skipped: deliveryCount("skipped"),
  nextAttemptAt: sql<
    string | null
  >`(select (extract(epoch from min(d.next_attempt_at))*1000)::bigint from telegram_broadcast_deliveries d where d.broadcast_id=${broadcastReference} and d.status='queued')`,
};
export async function broadcastProgress(id: string) {
  z.string().uuid().parse(id);
  const [row] = await db
    .select(progressFields)
    .from(broadcasts)
    .where(eq(broadcasts.id, id));
  if (!row) throw new CommunityError("Рассылка не найдена");
  return {
    ...row,
    nextAttemptAt: row.nextAttemptAt ? Number(row.nextAttemptAt) : null,
  };
}
export async function broadcastHistory() {
  return db
    .select(progressFields)
    .from(broadcasts)
    .orderBy(desc(broadcasts.createdAt))
    .limit(20);
}
