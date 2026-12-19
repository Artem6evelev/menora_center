"use client";

import { useRef, useState } from "react";
import { Check, Copy, ExternalLink, Play, Share2, X } from "lucide-react";
import { type Locale, translate } from "@/lib/locale";
import { Artwork } from "./artwork";
import { embedUrl } from "./catalogue";
import s from "./library.module.css";

export function Player({ title, id, image, fallback, lang }: {
  title: string; id: string; image: string; fallback: string; lang: Locale;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={s.player}>
      {open ? (
        <iframe
          src={embedUrl(id)}
          title={title}
          allow="encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <button type="button" onClick={() => setOpen(true)}
          aria-label={translate(lang)("Смотреть урок", "Watch lesson", "לצפייה בשיעור")}>
          <Artwork src={image} fallback={fallback} priority />
          <span className={s.play}><Play fill="currentColor" aria-hidden /></span>
        </button>
      )}
    </div>
  );
}

export function Description({ text, lang }: { text: string; lang: Locale }) {
  const [expanded, setExpanded] = useState(false);
  const t = translate(lang);
  const long = text.length > 280 || text.split("\n").length > 4;
  return (
    <div className={s.description}>
      <p className={long && !expanded ? s.preview : undefined} dir="auto">{text}</p>
      {long && (
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? t("Свернуть", "Show less", "פחות") : t("Показать полностью", "Read more", "הצגת עוד")}
        </button>
      )}
    </div>
  );
}

export function Actions({ title, path, youtube, lang }: {
  title: string; path: string; youtube: string; lang: Locale;
}) {
  const t = translate(lang);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);

  function showLink(url: string, select: boolean) {
    setLink(url);
    setManual(select);
    dialog.current?.showModal();
    if (select) requestAnimationFrame(() => input.current?.select());
  }

  async function copy() {
    const url = location.origin + path;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      dialog.current?.close();
      setTimeout(() => setCopied(false), 2400);
    } catch {
      showLink(url, true);
    }
  }

  async function share() {
    const url = location.origin + path;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    showLink(url, false);
  }

  const copyLabel = t("Скопировать ссылку", "Copy link", "העתקת קישור");
  const shareLabel = t("Поделиться", "Share", "שיתוף");
  return (
    <div className={s.actions}>
      <button type="button" className={s.primary} onClick={share}>
        <Share2 size={17} aria-hidden />{shareLabel}
      </button>
      <button type="button" className={s.button} onClick={copy} aria-live="polite">
        {copied ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />}
        {copied ? t("Скопировано", "Copied", "הועתק") : copyLabel}
      </button>
      <a className={s.button} href={youtube} target="_blank" rel="noopener noreferrer">
        <ExternalLink size={17} aria-hidden />{t("Открыть на YouTube", "Open on YouTube", "פתיחה ב-YouTube")}
      </a>
      <dialog className={s.dialog} ref={dialog} aria-label={shareLabel}>
        <div>
          <h2>{shareLabel}</h2>
          <button type="button" className={s.button} onClick={() => dialog.current?.close()}
            aria-label={t("Закрыть", "Close", "סגירה")}><X size={18} /></button>
        </div>
        <p>{title}</p>
        <input readOnly ref={input} value={link} dir="ltr" onFocus={(e) => e.target.select()}
          aria-label={t("Ссылка на урок", "Lesson link", "קישור לשיעור")} />
        {manual ? (
          <p role="status">{t("Скопируйте ссылку из поля выше.", "Copy the link from the field above.",
            "העתיקו את הקישור מהשדה למעלה.")}</p>
        ) : <button type="button" className={s.primary} onClick={copy}>{copyLabel}</button>}
      </dialog>
    </div>
  );
}
