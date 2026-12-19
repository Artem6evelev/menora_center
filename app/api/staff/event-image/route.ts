import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { requireStaff } from "@/lib/community/server";
import { requireMiniAppSameOrigin } from "@/lib/telegram/miniapp-http";
import { storageOptions } from "@/lib/media/storage-options";

export const runtime = "nodejs";
const limit = 4 * 1024 * 1024;
const fail = (status: number) => Response.json({ ok: false }, { status });
export async function POST(request: Request) {
  try {
    requireMiniAppSameOrigin(request);
    await requireStaff();
  } catch { return fail(403); }
  const type = request.headers.get("content-type");
  if (!type || !["image/jpeg", "image/png", "image/webp"].includes(type)) return fail(415);
  if (Number(request.headers.get("content-length")) > limit) return fail(413);
  const reader = request.body?.getReader();
  if (!reader) return fail(400);
  let bytes: Buffer;
  try {
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) { await reader.cancel(); return fail(413); }
      chunks.push(value);
    }
    const source = sharp(Buffer.concat(chunks), { limitInputPixels: 24000000, failOn: "warning" });
    const info = await source.metadata();
    if (type !== "image/" + info.format || (info.pages ?? 1) !== 1) return fail(415);
    bytes = await source.rotate().resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 86 }).toBuffer();
    if (bytes.length > limit) return fail(413);
  } catch { return fail(415); }
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return fail(503);
    const bucket = createClient(url, key, storageOptions(url, key)).storage.from("events");
    const name = randomUUID() + ".webp";
    const { error } = await bucket.upload(name, bytes, { upsert: false, contentType: "image/webp" });
    if (error) return fail(503);
    return Response.json({ ok: true, url: bucket.getPublicUrl(name).data.publicUrl });
  } catch { return fail(503); }
}
