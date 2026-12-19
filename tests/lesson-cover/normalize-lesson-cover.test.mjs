import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {
  LESSON_COVER_MAX_BYTES,
  LESSON_COVER_MAX_PIXELS,
  normalizeLessonCover as normalize,
} from "../../lib/media/normalize-lesson-cover.ts";

const solid = (background = "red", width = 32, height = 18) =>
  sharp({ create: { width, height, channels: 4, background } });
const pixel = async (jpeg, left, top) => {
  const rgb = await sharp(jpeg).extract({ left, top, width: 1, height: 1 }).raw().toBuffer();
  return [...rgb].map(channel => Math.round(channel / 255));
};

for (const format of ["jpeg", "png", "webp"]) {
  test(format + " decodes to opaque 1280×720 JPEG", async () => {
    const bytes = await solid()[format]().toBuffer();
    const cover = await normalize(bytes, "image/" + format);
    const { format: output, width, height, hasAlpha } = await sharp(cover).metadata();
    assert.deepEqual([output, width, height, hasAlpha], ["jpeg", 1280, 720, false]);
  });
}

test("crop keeps the centre without distorting a wide source", async () => {
  const middle = await solid("lime").png().toBuffer();
  const bytes = await solid("red", 64, 18)
    .composite([{ input: middle, left: 16, top: 0 }]).png().toBuffer();
  const jpeg = await normalize(bytes, "image/png");
  for (const x of [90, 640, 1190]) assert.deepEqual(await pixel(jpeg, x, 360), [0, 1, 0]);
});

test("orientation is applied before cropping and private metadata is removed", async () => {
  const right = await solid("blue", 9, 32).png().toBuffer();
  const bytes = await solid("red", 18, 32)
    .composite([{ input: right, left: 9, top: 0 }])
    .withMetadata({ orientation: 6 })
    .jpeg({ quality: 100, chromaSubsampling: "4:4:4" }).toBuffer();
  assert.equal((await sharp(bytes).metadata()).orientation, 6);
  const jpeg = await normalize(bytes, "image/jpeg");
  const meta = await sharp(jpeg).metadata();
  for (const tag of ["exif", "icc", "xmp", "iptc", "orientation"]) assert.equal(meta[tag], undefined);
  assert.deepEqual(await pixel(jpeg, 640, 100), [1, 0, 0]);
  assert.deepEqual(await pixel(jpeg, 640, 620), [0, 0, 1]);
});

test("transparent parts are flattened on white", async () => {
  const png = await solid("transparent").png().toBuffer();
  assert.deepEqual(await pixel(await normalize(png, "image/png"), 10, 10), [1, 1, 1]);
});

test("empty, oversized, invalid, mislabeled and truncated uploads fail closed", async () => {
  const png = await solid().png().toBuffer();
  const jpeg = await solid().jpeg().toBuffer();
  const tooLarge = Buffer.alloc(LESSON_COVER_MAX_BYTES + 1);
  jpeg.copy(tooLarge);
  await assert.rejects(normalize(tooLarge, "image/jpeg"), /10 МБ/);
  for (const [bytes, mime] of [
    [Buffer.alloc(0), "image/png"], [png, "image/jpeg"], [jpeg, "image/webp"],
    [png, ""], [Buffer.from("<svg/>"), "image/png"], [await solid().gif().toBuffer(), "image/gif"],
    [jpeg.subarray(0, -20), "image/jpeg"], [png.subarray(0, 45), "image/png"],
  ]) await assert.rejects(normalize(bytes, mime));
});

test("small compressed file exceeding the pixel budget is rejected", async () => {
  const width = 5000, height = Math.floor(LESSON_COVER_MAX_PIXELS / width) + 1;
  const bytes = await solid("red", width, height).jpeg().toBuffer();
  assert.ok(bytes.length < LESSON_COVER_MAX_BYTES);
  await assert.rejects(normalize(bytes, "image/jpeg"), /24 Мп/);
});

test("animated WebP and APNG are rejected even on decoders exposing only frame one", async () => {
  const webp = Buffer.from("UklGRpQAAABXRUJQVlA4WAoAAAACAAAAAwAAAwAAQU5JTQYAAAD/////AABBTk1GMAAAAAAAAAAAAAMAAAMAADIAAAJWUDggGAAAADABAJ0BKgQABAABQCYlpAADcAD+/TZoAEFOTUYwAAAAAAAAAAAAAwAAAwAAMgAAAFZQOCAYAAAANAEAnQEqBAAEAAAAJiWkAANwAP789AAA", "base64");
  const apng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACGFjVEwAAAACAAAAAPONk3AAAAAaZmNUTAAAAAAAAAABAAAAAQAAAAAAAAAAAAEACgAAWn8w0AAAAAxJREFUeJxj+M/AAAADAQEAyf6S7wAAABpmY1RMAAAAAQAAAAEAAAABAAAAAAAAAAAAAQAKAADBDNoEAAAAEGZkQVQAAAACeJxjYGD4DwABAwEAaL/t9AAAAABJRU5ErkJggg==", "base64");
  assert.equal((await sharp(webp).metadata()).pages, 2);
  assert.equal((await sharp(apng).metadata()).format, "png");
  await assert.rejects(normalize(webp, "image/webp"));
  await assert.rejects(normalize(apng, "image/png"));
});
