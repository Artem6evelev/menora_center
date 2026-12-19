"use server";

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { storageOptions } from "@/lib/media/storage-options";
import { communityErrorMessage } from "@/lib/community/errors";
import { validateBroadcastImage } from "@/lib/telegram/broadcast-image";
import { requireMediaAdmin } from "@/lib/media-write";

export async function uploadMediaImage(form: FormData) {
  await requireMediaAdmin();

  const file = form.get("file");
  if (!(file instanceof File) || file.size > 800 * 1024)
    return { success: false, error: "Выберите изображение меньшего размера" };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const errorText =
    "Не удалось загрузить файл. Попробуйте вставить ссылку на изображение.";
  if (!url || !key) return { success: false, error: errorText };
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { extension } = validateBroadcastImage(bytes, file.type);
    const storage = createClient(url, key, storageOptions(url, key)).storage.from("images");
    const object = `lecturers/${randomUUID()}.${extension}`;
    const { error } = await storage.upload(object, bytes, {
      contentType: file.type,
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) return { success: false, error: errorText };
    return { success: true, url: storage.getPublicUrl(object).data.publicUrl };
  } catch (error) {
    return { success: false, error: communityErrorMessage(error, errorText) };
  }
}
