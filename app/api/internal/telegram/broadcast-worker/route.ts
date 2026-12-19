import { secretMatches } from "@/lib/telegram/safety";
import { drainBroadcasts, videoWorkerEnabled, videoWorkerHost } from "@/lib/telegram/broadcast";
import {
  miniAppResponse,
  miniAppErrorResponse,
} from "@/lib/telegram/miniapp-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function canonicalTarget(request: Request) {
  const url = new URL(request.url);
  try {
    const origin = new URL(process.env.NEXT_PUBLIC_APP_URL || "");
    return origin.protocol === "https:" && origin.host === videoWorkerHost &&
      url.origin === origin.origin &&
      request.headers.get("host") === origin.host &&
      url.pathname === "/api/internal/telegram/broadcast-worker" && !url.search;
  } catch {
    return false;
  }
}

export async function HEAD() {
  return new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  if (request.method !== "GET") return HEAD();
  const secret = process.env.CRON_SECRET;
  if (
    !secret || !/^[A-Za-z0-9_-]{32,256}$/.test(secret) ||
    !secretMatches(request.headers.get("authorization"), `Bearer ${secret}`)
  ) return miniAppResponse({ ok: false, error: "unauthorized" }, 401);
  if (!videoWorkerEnabled())
    return miniAppResponse({ ok: false, error: "worker_disabled" }, 403);
  if (!canonicalTarget(request))
    return miniAppResponse({ ok: false, error: "invalid_target" }, 400);
  try {
    return miniAppResponse({ ok: true, ...(await drainBroadcasts({ kind: "videos" })) });
  } catch (error) {
    return miniAppErrorResponse(error);
  }
}
