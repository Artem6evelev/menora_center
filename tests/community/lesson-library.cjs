// node --require tsx/cjs tests/community/lesson-library.cjs
// Pure catalogue logic. No database, browser, external services or credentials.
const assert = require("node:assert/strict");
const {
  filterLessons,
  pageUrl,
  publicationDate,
  upNext,
} = require("../../components/lessons/catalogue.ts");

const rows = Array.from({ length: 27 }, (_, i) => ({
  id: String(i),
  youtubeId: "video-" + i,
  title: i % 2 ? "Семья. Глава № " + i : "Свет и тишина",
  authorSlug: i % 2 ? "teach-a" : "teach-b",
  speaker: i % 2 ? "Лектор Тестовый" : "Учёный Л.",
  category: i % 3 ? "Тора" : "Шаббат",
  publishedAt: i === 0 ? null : new Date(Date.UTC(2026, 0, i)),
}));

function check(name, value, expected) {
  assert.deepStrictEqual(value, expected, name);
  console.log("PASS", name);
}
const matching = (query) => filterLessons(rows, query, "ru");
const ids = (query) => matching(query).items.map((row) => row.id);

check("First page, newest first", ids({}), [
  "26", "25", "24", "23", "22", "21", "20", "19", "18", "17", "16", "15",
]);
check("Oldest known date", ids({ sort: "oldest" })[0], "1");
check("Undated records last", ids({ page: "3" }), ["2", "1", "0"]);
check("Clamp to last page without losing undated records",
  ids({ page: "99999", sort: "oldest" }), ["25", "26", "0"]);
check("Negative page", matching({ page: "-3" }).page, 1);
check("Unsafe integer", matching({ page: "1e100" }).page, 1);

check("Combined author and title, Cyrillic, spaces and topic",
  matching({ q: "  ученый    СВЕТ ", topic: "Шаббат", author: "teach-b" }).total, 5);
check("Exclude other authors", matching({ q: "Семья", author: "teach-b" }).total, 0);
check("Intersect topic, slug and title",
  matching({ q: "Семья", author: "teach-a", topic: "Тора" }).total, 9);
check("No wildcard expansion", matching({ q: "%_///" }).total, 0);
check("Ignore malformed duplicate parameters", matching({ q: ["x", "y"] }).total, 27);
check("Empty library", filterLessons([], {}, "ru").items.length, 0);
check("One lesson", filterLessons([rows[3]], {}, "ru").items.length, 1);
check("Encode filters without creating URL fragments",
  pageUrl("/lessons", "ru", { sort: "", author: "a?a#b", topic: "a+b" }),
  "/lessons?author=a%3Fa%23b&topic=a%2Bb");

const copies = [rows[1], { ...rows[1], id: "copy" }];
check("Exclude current lesson and its copies", upNext(copies, rows[1]), []);
check("Deduplicate recommendations by YouTube ID", upNext(copies, rows[2]).length, 1);
check("Bound recommendations", upNext([...rows, ...rows], rows[2]).length, 8);
check("Publication date follows Jerusalem time",
  publicationDate("ru", new Date("2026-12-15T23:00:00Z")).slice(0, 2), "16");
