import { locale, translate } from "@/lib/locale";

// Sent as plain text. Neither Telegram HTML nor Markdown parses user input.
export function videoCaption(title: string, author: string, language?: string | null) {
  const t = translate(locale(language));
  const line = (value: string) => value.replace(/\s+/g, " ").trim();
  return [
    t("🎬 Новый урок в Menorah Center", "🎬 New lesson at Menorah Center", "🎬 שיעור חדש במנורה סנטר"),
    "",
    "«" + line(title) + "»",
    "",
    "🎙 " + t("Автор", "Author", "מאת") + " — " + line(author),
    "",
    t("Приятного просмотра!", "Enjoy watching!", "צפייה מהנה!"),
  ].join("\n");
}
