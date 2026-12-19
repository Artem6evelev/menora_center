"use client";

import { useEffect, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpDown, ChevronDown, ChevronLeft, ChevronRight, LoaderCircle, Search,
  SearchX, UserRound, X,
} from "lucide-react";
import { translate, type Locale } from "@/lib/locale";
import { pageUrl, type filterLessons } from "./catalogue";
import s from "./library.module.css";

type Filters = ReturnType<typeof filterLessons>["filters"];

function Topics({ lang, topics, current, choose }: {
  lang: Locale; topics: string[]; current: string; choose: (topic: string) => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const rtl = lang === "he";
  const t = translate(lang);

  useLayoutEffect(() => {
    const row = rail.current!;
    const update = () => {
      const offset = Math.abs(row.scrollLeft);
      setEdges({ start: offset > 2, end: offset + row.clientWidth < row.scrollWidth - 2 });
    };
    const active = row.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (active) {
      const parent = row.getBoundingClientRect();
      const rect = active.getBoundingClientRect();
      if (rect.left < parent.left || rect.right > parent.right) {
        row.scrollBy({ left: rect.left - parent.left + (rect.width - parent.width) / 2 });
      }
    }
    update();
    const observer = new ResizeObserver(update);
    observer.observe(row);
    row.addEventListener("scroll", update);
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", update);
    };
  }, [topics, current]);

  const advance = (dir: number) => {
    const row = rail.current!;
    row.scrollBy({ left: row.clientWidth * .75 * dir * (rtl ? -1 : 1) });
  };

  return (
    <div className={s.rail} role="group" aria-label={t("Темы", "Topics", "נושאים")}>
      <div className={s.topics} ref={rail}>
        {["", ...topics].map((topic) => (
          <button key={topic} type="button" aria-pressed={current === topic}
            className={s.chip} title={topic || undefined} onClick={() => choose(topic)}>
            {topic || t("Все темы", "All topics", "כל הנושאים")}
          </button>
        ))}
      </div>
      {edges.start && (
        <button className={s.earlier} type="button" onClick={() => advance(-1)}
          aria-label={t("Предыдущие темы", "Previous topics", "נושאים קודמים")}>
          <ChevronLeft size={18} />
        </button>
      )}
      {edges.end && (
        <button className={s.later} type="button" onClick={() => advance(1)}
          aria-label={t("Следующие темы", "More topics", "נושאים נוספים")}>
          <ChevronRight size={18} />
        </button>
      )}
    </div>
  );
}

type Props = Pick<ReturnType<typeof filterLessons>, "authors" | "topics" | "total" | "filters"> & {
  lang: Locale;
  children: ReactNode;
};

export default function LessonsClient({ lang, authors, topics, total, filters, children }: Props) {
  const t = translate(lang);
  const router = useRouter();
  const [draft, setDraft] = useState(filters);
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const box = useRef<HTMLInputElement>(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  function change(patch: Partial<Filters>, delayed = false) {
    clearTimeout(timer.current);
    const next = { ...draft, ...patch };
    setDraft(next);
    const apply = () => start(() => {
      router.replace(pageUrl("/lessons", lang, next), { scroll: false });
    });
    if (delayed) timer.current = setTimeout(apply, 240);
    else apply();
  }

  function reset() {
    change({ q: "", topic: "", author: "", sort: "" });
    box.current?.focus();
  }

  return (
    <>
      <form role="search" className={s.filters}
        onSubmit={(event) => { event.preventDefault(); change({}); }}>
        <h1 className={s.heading}>{t("Уроки", "Lessons", "שיעורים")}</h1>
        <div className={s.search}>
          <input ref={box} type="search" value={draft.q} maxLength={160} name="q"
            placeholder={t("Поиск по названию или автору", "Search lessons or authors", "חיפוש לפי נושא או מרצה")}
            aria-label={t("Поиск по названию или автору", "Search lessons or authors", "חיפוש לפי נושא או מרצה")}
            onChange={(event) => change({ q: event.target.value }, true)} />
          {draft.q && (
            <button type="button" className={s.clear} onClick={() => {
              change({ q: "" });
              box.current?.focus();
            }} aria-label={t("Очистить поиск", "Clear search", "ניקוי חיפוש")}><X size={18} /></button>
          )}
          <button type="submit" className={s.find} aria-label={t("Найти", "Search", "חיפוש")}>
            {pending ? <LoaderCircle className={s.spinner} size={20} /> : <Search size={20} />}
          </button>
        </div>
        <div className={s.selectors}>
          <label className={s.select}>
            <UserRound aria-hidden size={16} />
            <select name="author" value={draft.author} aria-label={t("Автор", "Author", "מרצה")}
              onChange={(event) => change({ author: event.target.value })}>
              <option value="">{t("Все авторы", "All authors", "כל המרצים")}</option>
              {authors.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}
            </select>
            <ChevronDown size={15} aria-hidden />
          </label>
          <label className={s.select}>
            <ArrowUpDown aria-hidden size={16} />
            <select name="sort" value={draft.sort} aria-label={t("Сортировка", "Sort", "מיון")}
              onChange={(event) => change({ sort: event.target.value })}>
              <option value="">{t("Сначала новые", "Newest first", "מהחדש לישן")}</option>
              <option value="oldest">{t("Сначала старые", "Oldest first", "מהישן לחדש")}</option>
            </select>
            <ChevronDown size={15} aria-hidden />
          </label>
        </div>
        <div className={s.tools}>
          {topics.length > 0 && (
            <Topics topics={topics} current={draft.topic} lang={lang}
              choose={(topic) => change({ topic })} />
          )}
          {Object.values(draft).some(Boolean) && (
            <button type="button" className={s.reset} onClick={reset}
              aria-label={t("Сбросить фильтры", "Reset filters", "איפוס מסננים")}>
              <X size={16} aria-hidden />{t("Сбросить", "Reset", "איפוס")}
            </button>
          )}
        </div>
      </form>
      <div aria-busy={pending}>
        <span role="status" className="sr-only">
          {t("Найдено уроков", "Lessons found", "שיעורים שנמצאו")} {total}
        </span>
        {total > 0 ? children : (
          <div className={s.empty}>
            <SearchX aria-hidden />
            <h2>{t("Уроков не найдено", "No lessons found", "לא נמצאו שיעורים")}</h2>
            <p>{t("Попробуйте другой запрос или выберите другую тему.",
              "Try different words or another topic.", "נסו ביטוי או נושא אחר.")}</p>
            <button type="button" className={s.primary} onClick={reset}>
              {t("Показать все уроки", "Show all lessons", "כל השיעורים")}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
