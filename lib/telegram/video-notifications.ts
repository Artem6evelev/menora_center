import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, isNull, isNotNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  telegramContacts as contacts,
  telegramBroadcasts as campaigns,
  telegramBroadcastDeliveries as deliveries,
  users,
  userIdentities as identities,
} from "@/lib/db/schema";
import { thumbnail } from "@/lib/media";
import { publicVideos } from "@/lib/public-authors";
import { videoCaption } from "./video-copy";
import { translate, locale } from "@/lib/locale";
import type { MiniAppTransaction } from "./miniapp-user";
import { telegramApi, TelegramApiError } from "./bot-api";
import { telegramAppUrl } from "./safety";
import { TELEGRAM_PROVIDER_INSTANCE } from "./miniapp-config";

function recipients(tx: Pick<MiniAppTransaction, "select">) {
  return tx
    .select({
      id: contacts.id,
      language: contacts.languageCode,
      chat: contacts.telegramChatId,
    })
    .from(contacts)
    .innerJoin(users, eq(users.id, contacts.userId))
    .innerJoin(
      identities,
      and(
        eq(identities.userId, users.id),
        eq(identities.provider, "telegram"),
        eq(identities.providerInstance, TELEGRAM_PROVIDER_INSTANCE),
        eq(identities.providerUserId, contacts.telegramUserId),
        isNotNull(identities.verifiedAt),
        isNull(identities.disabledAt),
      ),
    );
}
const eligible = and(
  isNull(users.identityDisabledAt),
  eq(contacts.isPrimary, true),
  eq(contacts.videoNotifications, true),
  eq(contacts.marketingStatus, "subscribed"),
  isNull(contacts.blockedAt),
  sql`btrim(${contacts.telegramChatId}) <> ''`,
  sql`(${contacts.unsubscribedAt} is null or ${contacts.marketingOptInAt} > ${contacts.unsubscribedAt})`,
);

export async function enqueueVideo(
  tx: MiniAppTransaction,
  actor: string,
  videoId: string,
  title: string,
) {
  const [lesson] = await publicVideos(videoId, tx);
  // A newly published lesson must resolve to a public lecturer. Otherwise
  // roll back the publication with its event instead of losing the outbox.
  if (!lesson?.authorSlug || !lesson.speaker) throw new Error("inactive");
  const id = randomUUID();
  const rows = await recipients(tx).where(eligible);
  await tx
    .insert(campaigns)
    .values({
      id,
      videoId,
      requestKey: randomUUID(),
      createdBy: actor,
      message: "🎬 " + title,
      recipientCount: rows.length,
      status: rows.length ? "queued" : "completed",
      audience: { kind: "video_opt_in" },
    });
  for (let i = 0; i < rows.length; i += 250) {
    await tx
      .insert(deliveries)
      .values(
        rows
          .slice(i, i + 250)
          .map((row) => ({ broadcastId: id, contactId: row.id })),
      );
  }
  return rows.length ? id : null;
}

// Plain text, no parse_mode for user-generated content.
export async function deliverVideo(
  videoId: string,
  contactId: string,
  chat: string | null,
) {
  if (!chat) return false;
  const [video] = await publicVideos(videoId);
  if (!video?.authorSlug || !video.speaker) return false;
  const current = async () =>
    (
      await recipients(db).where(
        and(
          eligible,
          eq(contacts.id, contactId),
          eq(contacts.telegramChatId, chat),
        ),
      )
    )[0];
  const person = await current();
  if (!person) return false;
  const t = translate(locale(person.language));
  const caption = videoCaption(video.title, video.speaker, person.language);
  const origin = telegramAppUrl();
  const url = new URL("/authors/" + encodeURIComponent(video.authorSlug) + "?tab=videos", origin);
  const base = {
    chat_id: chat,
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: t("▶ Смотреть урок", "▶ Watch video", "▶ צפייה בסרטון"),
            url: new URL("/lessons/" + encodeURIComponent(video.id), origin).href,
          },
        ],
        [
          {
            text: t(
              "📚 Все уроки автора",
              "📚 All videos by this author",
              "📚 כל סרטוני המרצה",
            ),
            url: url.href,
          },
        ],
      ],
    },
  };
  try {
    await telegramApi("sendPhoto", {
      ...base,
      photo: thumbnail(video.youtubeId),
      caption,
    });
  } catch (error) {
    if (
      !(
        error instanceof TelegramApiError &&
        error.kind === "permanent" &&
        error.badRequest
      )
    )
      throw error;
    await new Promise((resolve) => setTimeout(resolve, 85));
    // No stale author or lesson after a rejected photo request.
    const [latest] = await publicVideos(videoId);
    if (latest?.authorSlug !== video.authorSlug || latest.speaker !== video.speaker ||
        latest.title !== video.title || !(await current())) return false;
    await telegramApi("sendMessage", { ...base, text: caption });
  }
  return true;
}
