import "server-only";
export class TelegramApiError extends Error {
  constructor(
    public kind:
      | "rate_limit"
      | "blocked"
      | "permanent"
      | "temporary"
      | "unknown",
    public retryAfter = 0,
    public badRequest = false,
  ) {
    super(kind);
  }
}
/** No automatic HTTP retries: network/invalid responses have uncertain delivery outcome. */
export async function telegramApi(
  method: string,
  body: Record<string, unknown>,
) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new TelegramApiError("permanent");
  let response: Response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
  } catch {
    throw new TelegramApiError("unknown");
  }
  let data: any;
  try {
    data = await response.json();
  } catch {
    throw new TelegramApiError("unknown");
  }
  if (data?.ok === true && response.ok && data.result != null) return data.result;
  // An opaque gateway response or a contradictory payload is not evidence
  // of non-delivery. Only a structured Telegram rejection permits retries.
  const code = data?.error_code;
  if (data?.ok !== false || !Number.isInteger(code) || code < 400 || code > 599 ||
      (!response.ok && response.status !== code))
    throw new TelegramApiError("unknown");
  if (code === 429)
    throw new TelegramApiError(
      "rate_limit",
      Math.min(86400, Math.max(1, Number(data.parameters?.retry_after) || 60)),
    );
  if (code === 403) throw new TelegramApiError("blocked");
  if (code >= 500) throw new TelegramApiError("temporary");
  throw new TelegramApiError("permanent",0,code === 400);
}
