export type Locale = "ru" | "en" | "he";
export const locale = (raw?: string | null): Locale =>
  /^he|^iw/i.test(raw || "") ? "he" : /^en/i.test(raw || "") ? "en" : "ru";
export const translate =
  (lang: Locale) => (ru: string, en: string, he: string) =>
    ({ ru, en, he })[lang];
