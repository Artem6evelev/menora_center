import type { Locale } from "@/lib/locale";
import { kidsProgramTitles } from "./programs";

const key = "menora:kids:selection";
type Selection = { programTitle: string; lang: Locale; expires: number };

// A tab-local navigation hint across Clerk redirects. Never authorizes or submits an application.
export function rememberProgram(programTitle: string, lang: Locale, owner?: string | null) {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ programTitle, lang, owner: owner || undefined, expires: Date.now() + 30 * 60_000 }),
    );
  } catch {
    // Storage can be unavailable in private browsing. The full catalog is still usable.
    return false;
  }
  return true;
}

export function clearProgram(boundOnly = false) {
  try {
    if (boundOnly && !JSON.parse(sessionStorage.getItem(key) || "null")?.owner) return;
    sessionStorage.removeItem(key);
  } catch {
    // Browser storage is optional.
  }
}

export function takeProgram(userId: string): Selection | null {
  if (!userId) return null;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const item: Selection & { owner?: string } = JSON.parse(raw);
    if (
      (!item.owner || item.owner === userId) &&
      kidsProgramTitles.has(item.programTitle) &&
      ["ru", "en", "he"].includes(item.lang) &&
      Number.isFinite(item.expires) &&
      item.expires > Date.now()
    ) {
      // Bind after login and retain the original deadline through redirect/reload.
      if (!item.owner) sessionStorage.setItem(key, JSON.stringify({ ...item, owner: userId }));
      return item;
    }
    clearProgram();
  } catch {
    clearProgram();
    return null;
  }
  return null;
}
