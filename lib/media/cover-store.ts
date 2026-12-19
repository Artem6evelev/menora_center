import "server-only";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { storageOptions } from "@/lib/media/storage-options";
import { isLessonCover } from "@/lib/media";

const bucket = "lesson-covers";
function objectName(url: string) {
  if (!isLessonCover(url)) throw Error("invalid_cover");
  return createHash("sha256").update(url).digest("hex") + ".jpg";
}

// This bucket must already be private, with no browser access policies.
// Never fall back to the public bucket used for lecturer portraits.
async function privateStorage() {
  const origin = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!origin || !key) throw Error("storage_unavailable");
  const client = createClient(origin, key, storageOptions(origin, key));
  const { data, error } = await client.storage.getBucket(bucket);
  if (error || data?.public !== false) throw Error("storage_unavailable");
  return client.storage.from(bucket);
}

export async function storeCover(url: string, bytes: Buffer) {
  const store = await privateStorage();
  const { error } = await store.upload(objectName(url), bytes, {
    contentType: "image/jpeg", upsert: false, cacheControl: "0",
  });
  if (error) throw Error("storage_unavailable");
}
export async function readCover(url: string) {
  const store = await privateStorage();
  const { data, error } = await store.download(objectName(url));
  if (error || !data) throw Error("storage_unavailable");
  return data.arrayBuffer();
}
export async function discardNewCover(url: string) {
  const store = await privateStorage();
  const { error } = await store.remove([objectName(url)]);
  if (error) throw Error("storage_unavailable");
}
