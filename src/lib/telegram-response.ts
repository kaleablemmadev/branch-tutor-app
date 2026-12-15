// Telegram Bot API reports request success in the JSON body's "ok" field.
// HTTP 200 alone is not sufficient: Telegram can return an API-level error.
export function isTelegramApiSuccess(httpOk: boolean, payload: unknown): boolean {
  if (!httpOk || typeof payload !== 'object' || payload === null) return false;
  return (payload as { ok?: unknown }).ok === true;
}
