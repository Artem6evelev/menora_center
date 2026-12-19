"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { translate, type Locale } from "@/lib/locale";
import { pageUrl } from "./catalogue";
import s from "./library.module.css";

// Filters and pagination live in the URL. This tab-only scroll hint compensates
// for the App Router putting a remounted grid at the top after a soft navigation.
let previous: { href: string; top: number; opened: string } | undefined;

export function WatchLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} prefetch={false} className={s.watch} onNavigate={() => {
      if (location.pathname === "/lessons" || location.pathname.startsWith("/authors/")) {
        previous = { href: location.pathname + location.search, top: window.scrollY, opened: href };
      } else if (previous?.opened === location.pathname + location.search) {
        previous.opened = href;
      }
    }}>
      {children}
    </Link>
  );
}

export function ResumePosition() {
  const pathname = usePathname();
  const query = useSearchParams();
  useLayoutEffect(() => {
    const saved = previous;
    if (!saved || saved.href !== location.pathname + location.search) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: saved.top, behavior: "instant" });
      previous = undefined;
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, query]);
  return null;
}

export function BackToLessons({ lang }: { lang: Locale }) {
  const [href, setHref] = useState(pageUrl("/lessons", lang));
  const t = translate(lang);
  const pathname = usePathname();
  useEffect(() => {
    setHref(previous?.opened === location.pathname + location.search
      ? previous.href : pageUrl("/lessons", lang));
  }, [lang, pathname]);
  return (
    <Link href={href} className={s.back}>
      <ArrowLeft size={17} aria-hidden />
      {href.startsWith("/authors/")
        ? t("К автору", "Back to author", "חזרה למרצה")
        : t("К урокам", "Back to lessons", "חזרה לשיעורים")}
    </Link>
  );
}
