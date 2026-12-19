import { miniAppErrorResponse, miniAppResponse, readMiniAppJson, requireMiniAppSameOrigin } from "@/lib/telegram/miniapp-http";
import { db } from "@/lib/db";
import { validateTelegramMiniAppInitData } from "@/lib/telegram/miniapp-init-data";
import { miniAppCookieName, miniAppCookieOptions } from "@/lib/telegram/miniapp-config";
import { openMiniAppSession, withMiniAppSession, withMiniAppSessionRead } from "@/lib/telegram/miniapp-session";
import { createRegisteredProfile, parseFirstRegistration, miniAppProfileData, miniAppProfileTag, saveMiniAppProfile } from "@/lib/telegram/miniapp-profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return await withMiniAppSessionRead(async (tx, user) => {
      const response = miniAppResponse({ ok: true, ...await miniAppProfileData(tx, user) });
      response.headers.set("ETag", miniAppProfileTag(user));
      return response;
    });
  } catch (error) { return miniAppErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    requireMiniAppSameOrigin(request);
    const input = await readMiniAppJson(request);
    if (input && typeof input === "object" && "initData" in input) {
      // Full validation before any INSERT. Resolve identity, user and session atomically.
      const first = parseFirstRegistration(input);
      const proof = validateTelegramMiniAppInitData(first.initData);
      const session = await openMiniAppSession(proof, (tx, owner) => createRegisteredProfile(tx, owner, first.input));
      const response = miniAppResponse({ ok: true, ...await miniAppProfileData(db, session.user) });
      response.cookies.set(miniAppCookieName(), session.token, miniAppCookieOptions(session.ttl));
      return response;
    }
    return await withMiniAppSession(async (tx, user) => {
      const updated = await saveMiniAppProfile(tx, user, input, request.headers.get("if-match"), false);
      const response = miniAppResponse({ ok: true, ...await miniAppProfileData(tx, updated) });
      response.headers.set("ETag", miniAppProfileTag(updated));
      return response;
    });
  } catch (error) { return miniAppErrorResponse(error); }
}
