import { Buffer } from "node:buffer";
import sharp from "sharp";

export const LESSON_COVER_MAX_BYTES = 10 * 1024 * 1024;
export const LESSON_COVER_MAX_PIXELS = 24_000_000;

// Some decoders silently return only the first frame of an APNG or MPO.
function isSingleImage(input: Buffer, mime: string): boolean {
  if (mime === "image/png") {
    if (input.toString("hex", 0, 8) !== "89504e470d0a1a0a") return false;
    for (let i = 8; i + 12 <= input.length; i += 12 + input.readUInt32BE(i)) {
      const chunk = input.toString("latin1", i + 4, i + 8);
      if (chunk === "acTL") return false;
      if (chunk === "IDAT") return true;
    }
    return false;
  }
  if (mime === "image/jpeg") {
    if (input.toString("hex", 0, 3) !== "ffd8ff") return false;
    for (let i = input.indexOf("MPF\0", 4); i >= 0; i = input.indexOf("MPF\0", i + 4)) {
      if (input.readUInt16BE(i - 4) === 0xffe2) return false;
    }
    return true;
  }
  return mime === "image/webp" && input.toString("latin1", 0, 4) === "RIFF"
    && input.toString("latin1", 8, 12) === "WEBP";
}

/**
 * Node server only, after checking ownership and capping the request body.
 * Persist only the returned bytes, with content type image/jpeg.
 */
export async function normalizeLessonCover(input: Buffer, mimeType: string): Promise<Buffer> {
  if (!Buffer.isBuffer(input) || !input.length || input.length > LESSON_COVER_MAX_BYTES) {
    throw new Error("Выберите непустой файл до 10 МБ.");
  }
  if (isSingleImage(input, mimeType)) {
    try {
      const image = sharp(input, { failOn: "warning", limitInputPixels: LESSON_COVER_MAX_PIXELS });
      const meta = await image.metadata();
      if (mimeType === "image/" + meta.format && (meta.pages ?? 1) === 1) {
        return await image
          .rotate()
          .resize(1280, 720, { fit: "cover", position: "centre" })
          .flatten({ background: "#ffffff" })
          .jpeg({ quality: 88, chromaSubsampling: "4:4:4" })
          .toBuffer();
      }
    } catch {
      // Do not expose decoder errors or any metadata from an uploaded file.
    }
  }
  throw new Error("Загрузите одно изображение JPEG, PNG или WebP без анимации, до 24 Мп.");
}
