// app/api/webhooks/clerk/route.ts (или где он у тебя лежит)
import { Webhook } from "svix";
import { headers } from "next/headers";
import { WebhookEvent } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;

  if (!WEBHOOK_SECRET) {
    throw new Error("Пожалуйста, добавьте CLERK_WEBHOOK_SECRET в .env.local");
  }

  const headerPayload = await headers();
  const svix_id = headerPayload.get("svix-id");
  const svix_timestamp = headerPayload.get("svix-timestamp");
  const svix_signature = headerPayload.get("svix-signature");

  if (!svix_id || !svix_timestamp || !svix_signature) {
    return new Response("Ошибка: отсутствуют заголовки svix", { status: 400 });
  }

  const body = await req.text();

  const wh = new Webhook(WEBHOOK_SECRET);
  let evt: WebhookEvent;

  try {
    evt = wh.verify(body, {
      "svix-id": svix_id,
      "svix-timestamp": svix_timestamp,
      "svix-signature": svix_signature,
    }) as WebhookEvent;
  } catch {
    console.error("Не удалось проверить подпись Clerk");
    return new Response("Ошибка верификации", { status: 400 });
  }

  const eventType = evt.type;

  if (eventType === "user.created" || eventType === "user.updated") {
    const { id, email_addresses, image_url } = evt.data;
    const primaryEmail = email_addresses?.find(item => item.id === evt.data.primary_email_address_id)?.email_address || email_addresses?.[0]?.email_address || "";

    try {
      // A verified sign-in is a technical identity. Only the validated
      // questionnaire transaction provisions a new member, never a webhook.
      await db.update(users).set({
        ...(primaryEmail ? { email: primaryEmail } : {}),
        imageUrl: image_url || "",
      }).where(eq(users.id, id));
    } catch {
      console.error("Не удалось обновить данные входа");
      return new Response("Ошибка базы данных", { status: 500 });
    }
  }

  if (eventType === "user.deleted") {
    const { id } = evt.data;
    if (id) {
      try {
        await db.update(users).set({ identityDisabledAt: new Date() }).where(eq(users.id, id));

      } catch {
        console.error("Не удалось отключить доступ к аккаунту");
        return new Response("Ошибка базы данных", { status: 500 });
      }
    }
  }

  return new Response("Успешно", { status: 200 });
}
