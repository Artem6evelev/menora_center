export type Locale = "ru" | "en" | "he";
export const locale = (raw?: string | null): Locale =>
  /^he|^iw/i.test(raw || "") ? "he" : /^en/i.test(raw || "") ? "en" : "ru";
export const translate =
  (lang: Locale) => (ru: string, en: string, he: string) =>
    ({ ru, en, he })[lang];
export function questionnaireLabel(status: string, lang: Locale = "ru") {
  const t = translate(lang);
  return status === "passed"
    ? t("Анкета заполнена", "Questionnaire completed", "השאלון הושלם")
    : status === "partial"
      ? t("Анкета заполнена частично", "Partially completed", "השאלון מולא חלקית")
    : status === "outdated"
      ? t("Требуется обновление анкеты", "Update required", "נדרש עדכון לשאלון")
      : t("Анкета не заполнена", "Questionnaire incomplete", "השאלון לא הושלם");
}
