import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { MiniAppAuthError } from "./miniapp-errors";
import { miniAppCookieName } from "./miniapp-config";
import { assertValidatedTelegramInitData, type ValidatedTelegramInitData } from "./miniapp-init-data";

export const visitorCookie = () => miniAppCookieName() + "_interest";
export const visitorLifetime = 900;
function digest(input: string) {
  const key = process.env.TELEGRAM_BOT_TOKEN;
  if (!key) throw new MiniAppAuthError(503, "unavailable");
  return createHmac("sha256", key).update("interest-only:" + input).digest("hex");
}
// No session, profile or Telegram ID. Only a voluntary callback on a public event.
export function signVisitor(proof: ValidatedTelegramInitData) {
  assertValidatedTelegramInitData(proof);
  const value = digest("subject:" + proof.user.id) + "." + (Math.floor(Date.now()/1000) + visitorLifetime);
  return value + "." + digest(value);
}
export function visitorOwner(raw: string | undefined) {
  const parts = raw?.match(/^([a-f0-9]{64})\.(\d{10})\.([a-f0-9]{64})$/);
  if (!parts || Number(parts[2]) <= Date.now()/1000 ||
      !timingSafeEqual(Buffer.from(parts[3]), Buffer.from(digest(parts[1] + "." + parts[2]))))
    throw new MiniAppAuthError(401, "unauthenticated");
  return parts[1];
}
