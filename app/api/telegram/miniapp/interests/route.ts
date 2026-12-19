import { db } from "@/lib/db";
import { cookies } from "next/headers";
import { miniAppCookieName } from "@/lib/telegram/miniapp-config";
import { visitorCookie, visitorOwner } from "@/lib/telegram/interest-visitor";
import { withMiniAppSession } from "@/lib/telegram/miniapp-session";
import { eventInterestInput, limitInterestRequests, saveEventInterest } from "@/lib/events/interests";
import { interestError, interestJson, interestNetwork, interestResponse } from "@/lib/events/http";
export async function POST(request: Request) {
  try {
    const body = eventInterestInput.parse(await interestJson(request));
    const jar = await cookies();
    if (!jar.get(miniAppCookieName())?.value) {
      const owner = visitorOwner(jar.get(visitorCookie())?.value);
      await db.transaction(tx => limitInterestRequests(tx, interestNetwork(request)));
      const saved = await db.transaction(tx => saveEventInterest(tx, null, { ...body, invitationConsent: false }, "telegram", owner));
      return interestResponse(saved);
    }
    return await withMiniAppSession(async (tx, user) => {
      await limitInterestRequests(tx, interestNetwork(request));
      return interestResponse(await saveEventInterest(tx, user, body, "telegram", null));
    });
  } catch (error) { return interestError(error); }
}
