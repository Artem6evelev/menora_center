import type { Locale } from "@/lib/locale";
import { kidsProgramTitles } from "./programs";

const key = "menora:kids:selection";
type Selection = { programTitle: string; lang: Locale; expires: number };

// A one-shot navigation hint across Clerk redirects. Never used as authorization or submitted automatically.
export function rememberProgram(programTitle: string, lang: Locale) {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ programTitle, lang, expires: Date.now() + 30 * 60_000 }),
    );
  } catch {
    // Storage can be unavailable in private browsing. The full catalog is still usable.
    return false;
  }
  return true;
}

export function takeProgram(): Selection | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    sessionStorage.removeItem(key);
    const item: Selection = JSON.parse(raw);
    if (
      kidsProgramTitles.has(item.programTitle) &&
      ["ru", "en", "he"].includes(item.lang) &&
      Number.isFinite(item.expires) &&
      item.expires > Date.now()
    )
      return item;
  } catch {
    return null;
  }
  return null;
}
