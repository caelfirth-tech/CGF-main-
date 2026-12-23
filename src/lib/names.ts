export const EXCLUDED_META_ACCOUNT_IDS = new Set(["1384183329435078"]);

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
  return value.replace(/<[^>]+>/g, "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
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
