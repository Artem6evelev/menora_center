import { translate, type Locale } from "@/lib/locale";
import { appendLessonCover, type CoverChange } from "./LessonCoverField";

type SaveOptions = {
  lesson?: { id: string; revision: string } | null;
  change: CoverChange;
  lang: Locale;
} & (
  | { scope: "admin"; profile: string; intent: "draft" | "publish" | "keep" }
  | { scope: "author"; intent: "draft" | "submit" | "keep" }
);

type Result = { success: true; id: string } | { success: false; error: string };

export async function saveLesson(form: HTMLFormElement, options: SaveOptions): Promise<Result> {
  const t = translate(options.lang);
  const query = new URLSearchParams({ scope: options.scope });
  if (options.scope === "admin") query.set("profile", options.profile);
  if (options.lesson) {
    query.set("id", options.lesson.id);
    query.set("revision", options.lesson.revision);
  }

  const data = new FormData(form);
  data.delete("authorProfileId");
  data.set("intent", options.intent);
  appendLessonCover(data, options.change);

  const response = await fetch("/api/lessons/save?" + query, {
    method: "POST", body: data, credentials: "same-origin",
  });
  const result = response.headers.get("content-type")?.includes("application/json")
    ? await response.json() : null;
  if (response.ok && result?.success === true && typeof result.id === "string")
    return {success: true, id: result.id};
  if (result?.success === false && typeof result.error === "string")
    return {success: false, error: result.error};
  return {
    success: false,
    error: t(
      "Не удалось подтвердить сохранение. Проверьте список уроков и повторите попытку.",
      "Could not confirm the save. Check the lesson list and try again.",
      "השמירה לא אושרה. יש לבדוק את רשימת השיעורים ולנסות שוב.",
    ),
  };
}
