/** CGF's own ad account. Kept off client reports. Meta sync stays read-only. */
export const EXCLUDED_META_ACCOUNT_IDS = new Set(["1384183329435078"]);

/** Accounts that must not appear in client lists, the Reports dropdown, or the default ad report. */
export const HIDDEN_META_ACCOUNT_IDS = new Set(["1384183329435078", "2550543475433844"]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** Turns &#x27;, &#39;, and named entities into the characters people typed. */
export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0) return match;
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

export const KNOWN_BLANK_MAPPINGS: Record<string, string[]> = {
  "north star property care": ["1572025701251632"],
  "driftwood tree service": ["1842274936825541"],
  "dunne power": ["276104181416397"],
  "sawdust tree service": ["1449815230216068"],
  "newport interior wall systems": ["1439744397969244"],
};

export const SECONDARY_ACCOUNTS: Record<string, string[]> = {
  "canadoor systems": ["1018198449372514"],
  "mariposa building services": ["1073068590486251"],
  "olive tree exteriors": ["850635937695013"],
  "marble armour": ["673024890830314"],
  "murray ralston lawyers": ["1778711576464125"],
};

export function stripHtml(value: string): string {
  return decodeHtmlEntities(value).replace(/<[^>]+>/g, "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

export function plainText(value: string): string {
  return stripHtml(value).replace(/\\([\\`*_{}\[\]()#+\-.!$])/g, "$1");
}

export function normalizeName(value: string): string {
  return stripHtml(value)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const INITIALS_SKIP = new Set(["of", "and", "the", "inc", "ltd", "llc", "co"]);

function initials(normalized: string): string {
  return normalized
    .split(" ")
    .filter((word) => word && !INITIALS_SKIP.has(word))
    .map((word) => word[0])
    .join("");
}

export function matchClientName(text: string | null, clients: string[]): string | null {
  if (!text) return null;
  const haystack = ` ${normalizeName(text)} `;
  const hits = clients.filter((name) => normalizeName(name) && haystack.includes(` ${normalizeName(name)} `));
  return hits.sort((a, b) => b.length - a.length)[0] ?? null;
}

/** For labels that are only a client's name, such as a WhatsApp group: also accepts "K7" or "GLTE" when exactly one client fits. */
export function matchClientLabel(label: string | null, clients: string[]): string | null {
  const direct = matchClientName(label, clients);
  if (direct || !label) return direct;
  const key = normalizeName(label);
  if (key.length < 2) return null;
  const byPrefix = clients.filter((name) => normalizeName(name).startsWith(`${key} `));
  if (byPrefix.length > 0) return byPrefix.length === 1 ? byPrefix[0] : null;
  const byInitials = key.length >= 3 ? clients.filter((name) => initials(normalizeName(name)) === key) : [];
  return byInitials.length === 1 ? byInitials[0] : null;
}

const GENERIC_EMAIL_DOMAINS = new Set(["gmail", "googlemail", "outlook", "hotmail", "yahoo", "icloud", "me", "live", "cgfmediaco"]);

function compactName(value: string): string {
  return normalizeName(value).replace(/\s+/g, "");
}

function uniqueClientToken(label: string | null, clients: string[]): string | null {
  if (!label) return null;
  const tokens = normalizeName(label).split(" ").filter((token) => token.length >= 6);
  const hits = new Set<string>();
  for (const token of tokens) {
    const matched = clients.filter((name) => normalizeName(name).split(" ").includes(token));
    if (matched.length === 1) hits.add(matched[0]);
  }
  return hits.size === 1 ? [...hits][0] : null;
}

function matchClientEmail(email: string | null, clients: string[]): string | null {
  if (!email || !email.includes("@")) return null;
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  const root = domain.replace(/\.(com|ca|net|org|co)$/i, "").replace(/\./g, "");
  if (!root || GENERIC_EMAIL_DOMAINS.has(root)) return null;
  const compactRoot = compactName(root);
  const hits = clients.filter((name) => {
    const compact = compactName(name);
    return compact.length >= 8 && (compactRoot === compact || compactRoot.includes(compact) || compact.includes(compactRoot));
  });
  return hits.length === 1 ? hits[0] : null;
}

/** Match a Stripe customer, invoice, or charge to one Notion client. */
export function matchStripeClient(
  input: { names?: Array<string | null | undefined>; emails?: Array<string | null | undefined> },
  clients: string[],
): string | null {
  for (const name of input.names ?? []) {
    const hit = matchClientLabel(name ?? null, clients) ?? uniqueClientToken(name ?? null, clients);
    if (hit) return hit;
  }
  for (const email of input.emails ?? []) {
    const hit = matchClientEmail(email ?? null, clients);
    if (hit) return hit;
  }
  return null;
}

export function slugify(name: string): string {
  return (
    normalizeName(name)
      .replace(/\s+/g, "-")
      .slice(0, 60) || "client"
  );
}

export function numericAccountId(id: string): string {
  return id.replace(/^act_/, "").trim();
}

export function extractAccountIds(value: unknown): string[] {
  if (value == null) return [];
  const text = Array.isArray(value) ? value.map(String).join(" ") : String(value);
  const found = [...text.matchAll(/act[_=](\d{6,20})/gi)].map((match) => match[1]);
  return [...new Set(found)];
}

export function notionPageId(urlOrId: string | null | undefined): string | null {
  if (!urlOrId) return null;
  const hex = urlOrId.replace(/-/g, "").match(/[0-9a-f]{32}/i);
  return hex ? hex[0].toLowerCase() : null;
}

export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}
