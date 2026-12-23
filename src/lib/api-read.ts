/** Reads an API body without throwing "Unexpected end of JSON input" on an empty response. */
export async function readApiBody(response: Response): Promise<{ text: string; json: Record<string, unknown> | null }> {
  const text = await response.text();
  if (!text.trim()) return { text: "", json: null };
  try {
    const parsed = JSON.parse(text) as unknown;
    if (parsed && typeof parsed === "object") return { text, json: parsed as Record<string, unknown> };
    return { text, json: null };
  } catch {
    return { text, json: null };
  }
}

export function emptyBodyError(source: string, status: number): string {
  return `${source} returned HTTP ${status} with an empty response.`;
}

export function fathomError(status: number, json: Record<string, unknown> | null, text: string): string {
  if (status === 401 && !text.trim()) {
    return "Fathom rejected the saved key (HTTP 401). The response was empty, which is what an invalid Fathom key returns.";
  }
  const message = typeof json?.message === "string" ? json.message : "";
  if (status === 401) return `Fathom rejected the saved key (HTTP 401)${message ? `: ${message}` : "."}`;
  if (!text.trim()) return emptyBodyError("Fathom", status);
  return message || `Fathom request failed (HTTP ${status}).`;
}

export function slackError(status: number, json: Record<string, unknown> | null, text: string): string {
  const error = typeof json?.error === "string" ? json.error : "";
  if (error === "missing_scope") {
    return "Slack cannot read the standup channel. conversations.history needs the channels:history scope, and this bot token does not have it.";
  }
  if (error === "invalid_auth" || error === "not_authed") {
    return `Slack rejected the saved bot token (HTTP ${status}).`;
  }
  if (!text.trim()) return emptyBodyError("Slack", status);
  return error ? `Slack request failed (HTTP ${status}): ${error}.` : `Slack request failed (HTTP ${status}).`;
}

export function stripeError(status: number, json: Record<string, unknown> | null, text: string, savedKey: string): string {
  const error = json?.error && typeof json.error === "object" ? (json.error as { message?: unknown }) : null;
  const message = typeof error?.message === "string" ? error.message : "";
  const looksLikeId = /^mk_/i.test(savedKey) || /looks like the ID of an API key/i.test(message);
  if (looksLikeId) {
    return `Stripe rejected the saved credential (HTTP ${status}). The saved value is an API key ID, not the secret key.`;
  }
  if (status === 401) return `Stripe rejected the saved secret key (HTTP 401).`;
  if (!text.trim()) return emptyBodyError("Stripe", status);
  return `Stripe request failed (HTTP ${status}).`;
}

export function highlevelError(status: number, json: Record<string, unknown> | null, text: string): string {
  const message = typeof json?.message === "string" ? json.message : typeof json?.error === "string" ? json.error : "";
  if (status === 403 || /forbidden/i.test(message)) {
    return `HighLevel refused this request (HTTP ${status}).`;
  }
  if (!text.trim()) return emptyBodyError("HighLevel", status);
  return message ? `HighLevel request failed (HTTP ${status}): ${message}` : `HighLevel request failed (HTTP ${status}).`;
}
