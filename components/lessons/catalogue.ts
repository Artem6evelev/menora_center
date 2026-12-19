import type { Locale } from "@/lib/locale";
import type { PublicVideo } from "@/lib/public-authors";

export type Query = Record<string, string | string[] | undefined>;
export const param = (value: Query[string]) =>
  typeof value === "string" ? value : "";

export function pageUrl(
  path: string,
  lang: Locale,
  filters: Record<string, string> = {},
) {
  const query = new URLSearchParams();
  if (lang !== "ru") query.set("lang", lang);
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  return query.size ? path + "?" + query.toString() : path;
}

export const profilePath = (slug: string) => "/authors/" + encodeURIComponent(slug);
export const lessonPath = (id: string) => "/lessons/" + encodeURIComponent(id);
export const embedUrl = (id: string) =>
  "https://www.youtube-nocookie.com/embed/" + id + "?rel=0&playsinline=1";

export function publicationDate(lang: Locale, date: Date) {
  return new Intl.DateTimeFormat(lang, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "Asia/Jerusalem",
  }).format(date);
}

// Cards only need a single page. Never send the entire library to the client.
const pageSize = 12;
export function paginate<T>(rows: T[], requested: Query[string]) {
  const number = Number(param(requested));
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Number.isSafeInteger(number) && number > 0 ? Math.min(number, pages) : 1;
  const items = rows.slice((page - 1) * pageSize, page * pageSize);
  return { items, page, pages };
}

function normalize(value: string) {
  return value.toLowerCase().normalize("NFC").replaceAll("ё", "е").trim();
}

export function filterLessons(rows: PublicVideo[], query: Query, lang: Locale) {
  const topics = new Set<string>();
  const names = new Map<string, string>();
  for (const lesson of rows) {
    if (lesson.category?.trim()) topics.add(lesson.category.trim());
    if (lesson.speaker && lesson.authorSlug) names.set(lesson.authorSlug, lesson.speaker);
  }
  const authors = Array.from(names).sort((a, b) => a[1].localeCompare(b[1], lang));
  const filters = {
    q: param(query.q).slice(0, 160),
    topic: param(query.topic).slice(0, 255),
    author: param(query.author).slice(0, 255),
    sort: param(query.sort) === "oldest" ? "oldest" : "",
  };
  const terms = normalize(filters.q).split(/\s+/);
  const matches = rows.filter((row) => {
    if (filters.topic && row.category?.trim() !== filters.topic) return false;
    if (filters.author && row.authorSlug !== filters.author) return false;
    const text = normalize(row.title + " " + (row.speaker || ""));
    return terms.every((part) => text.includes(part));
  });
  // Undated legacy publications remain visible after dated ones in either order.
  matches.sort((a, b) => {
    if (!a.publishedAt || !b.publishedAt) return Number(!!b.publishedAt) - Number(!!a.publishedAt);
    const diff = a.publishedAt.getTime() - b.publishedAt.getTime();
    return filters.sort ? diff : -diff;
  });
  return {
    filters, topics: Array.from(topics), authors,
    total: matches.length, ...paginate(matches, query.page),
  };
}

export function upNext(rows: PublicVideo[], current: PublicVideo) {
  const seen = new Set([current.youtubeId]);
  const score = (row: PublicVideo) =>
    (row.category && row.category === current.category ? 2 : 0) +
    (row.authorSlug && row.authorSlug === current.authorSlug ? 1 : 0);
  return rows
    .filter((row) => {
      if (row.id === current.id || seen.has(row.youtubeId)) return false;
      seen.add(row.youtubeId);
      return true;
    })
    .sort((a, b) => score(b) - score(a))
    .slice(0, 8);
}
