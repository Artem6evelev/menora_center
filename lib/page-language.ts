import "server-only";
import { headers } from "next/headers";
import { locale } from "./locale";
export async function pageLanguage(lang?: string) {
  return locale(lang || (await headers()).get("accept-language"));
}
