import { currentMiniAppUser } from "@/lib/telegram/miniapp-session";
import { db } from "@/lib/db";
import { eventIntake } from "@/lib/events/intake";
import { interestError, interestJson, interestResponse } from "@/lib/events/http";
export async function POST(request: Request) {
  try { const body = await interestJson(request); return interestResponse(await eventIntake(db, await currentMiniAppUser(), body)); }
  catch (error) { return interestError(error); }
}
