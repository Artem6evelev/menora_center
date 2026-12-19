import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { canManageLessonCover, type LessonCoverContext } from "./lesson-cover-policy";
import { LESSON_COVER_MAX_BYTES, normalizeLessonCover } from "./normalize-lesson-cover";

export type PreparedLessonCover =
  | { kind: "keep" }
  | { kind: "remove" }
  | { kind: "replace"; bytes: Buffer; fileName: string; contentType: "image/jpeg" };

// Node runtime only. Supply server-resolved rows. The caller must also check lesson
// write permissions, enforce a body limit and recheck ownership at database commit.
// Only the two fields below can mutate a cover through this interface. Do not merge
// client-supplied imageUrl, user IDs, status or object paths into a database update.
export async function prepareLessonCover(
  data: FormData,
  context: LessonCoverContext,
): Promise<PreparedLessonCover> {
  const uploads = data.getAll("lessonCover");
  const resets = data.getAll("removeLessonCover");
  if (!uploads.length && !resets.length) return { kind: "keep" };
  if (!canManageLessonCover(context)) throw new Error("Нет доступа к обложке урока.");
  if (uploads.length + resets.length !== 1 || (resets.length && resets[0] !== "1")) {
    throw new Error("Выберите одно действие с обложкой.");
  }
  if (resets.length) return { kind: "remove" };
  const file = uploads[0];
  if (!file || typeof file === "string" || !file.size || file.size > LESSON_COVER_MAX_BYTES) {
    throw new Error("Выберите непустой файл до 10 МБ.");
  }
  const bytes = await normalizeLessonCover(Buffer.from(await file.arrayBuffer()), file.type);
  return {
    kind: "replace",
    bytes,
    fileName: randomUUID() + ".jpg",
    contentType: "image/jpeg",
  };
}
