// Retired compatibility path. Never proxy or redirect a stale cron request.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ ok: false, error: "retired" }, {
    status: 410,
    headers: { "Cache-Control": "no-store" },
  });
}
