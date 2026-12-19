import { z } from "zod";
import { writeVideo } from "@/lib/media-write";
import { videoInput } from "@/lib/media";
import { resolveEditor } from "@/lib/media/video-access";
import { prepareLessonCover } from "@/lib/media/prepare-lesson-cover";
import { LESSON_COVER_MAX_BYTES } from "@/lib/media/normalize-lesson-cover";

export const runtime = "nodejs";
const maxBody = LESSON_COVER_MAX_BYTES + 64 * 1024;
const headers = { "Cache-Control": "private, no-store" };
const fail = (status: number, error: string) =>
  Response.json({success:false, error}, {status, headers});

const target = z.object({
  scope: z.enum(["admin", "author"]),
  id: z.string().uuid().optional(),
  revision: z.string().regex(/^\d{1,10}$/).optional(),
  profile: z.string().uuid().optional(),
}).strict().refine(v => !!v.id === !!v.revision && (v.scope === "admin") === !!v.profile);

async function boundedForm(request: Request, length: number) {
  const reader = request.body?.getReader();
  if (!reader) throw Error("empty");
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    if (offset + value.byteLength > length) {
      await reader.cancel();
      throw Error("too_large");
    }
    bytes.set(value, offset);
    offset += value.byteLength;
  }
  if (length !== offset) throw Error("truncated");
  const form = await new Response(bytes, {
    headers: {"Content-Type": request.headers.get("content-type")!},
  }).formData();
  const allowed = new Set(["title","link","category","description","intent","lessonCover","removeLessonCover"]);
  const seen = new Set<string>();
  for (const [name, value] of form) {
    if (!allowed.has(name) || seen.has(name) || (name !== "lessonCover" && typeof value !== "string"))
      throw Error("invalid_fields");
    seen.add(name);
  }
  return form;
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  if (!origin || ![url.origin, new URL(process.env.NEXT_PUBLIC_APP_URL || url.origin).origin].includes(origin) ||
      request.headers.get("sec-fetch-site") === "cross-site")
    return fail(403, "Запрос должен быть отправлен с сайта.");
  const length = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(length) || length < 1 || length > maxBody)
    return fail(413,"Размер файла не должен превышать 10 МБ.");
  if (!/^multipart\/form-data;\s*boundary=/i.test(request.headers.get("content-type") || ""))
    return fail(415,"Неверный формат запроса.");
  const parsed = target.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success || Array.from(url.searchParams.keys()).some(k => url.searchParams.getAll(k).length !== 1))
    return fail(400,"Проверьте параметры урока.");
  const {scope, id, profile, revision} = parsed.data;
  try {
    const editor = await resolveEditor(scope, id ?? null, profile ?? null);
    if (!editor) return fail(403,"Нет доступа к этому уроку.");
    if (editor.old?.revision !== revision)
      return fail(409,"Урок изменён. Откройте актуальную версию перед сохранением.");
    const data = await boundedForm(request, length).catch(() => null);
    if (!data) return fail(400,"Проверьте поля урока.");
    const intent = data.get("intent");
    if (!(intent === "draft" || (intent === "keep" && id) ||
        (scope === "admin" && intent === "publish") || (scope === "author" && intent === "submit")))
      return fail(400, "Выберите допустимое действие.");
    const input = videoInput.safeParse({
      id,
      authorProfileId: editor.profile.id,
      title: data.get("title"), link: data.get("link"),
      description: data.get("description"), category: data.get("category"),
      isPublished: intent === "publish" || (intent === "keep" && !!editor.old?.isPublished),
    });
    if (!input.success) return fail(400,"Проверьте название, описание, категорию и ссылку на YouTube.");
    let cover;
    try {
      cover = await prepareLessonCover(data, editor.context);
    } catch {
      return fail(400,"Выберите одно изображение JPEG, PNG или WebP до 10 МБ и 24 Мп либо удалите обложку.");
    }
    const saved = await writeVideo(editor.actor.id, input.data, scope, {cover, revision:revision ?? null, intent});
    return Response.json(saved, {status: saved.success ? 200 : "conflict" in saved ? 409 : 422, headers});
  } catch {
    return fail(500,"Не удалось сохранить урок. Повторите попытку.");
  }
}
