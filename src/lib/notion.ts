import { notionPageId, safeHttpUrl, stripHtml } from "./names";

export const CLIENT_HUB_DATABASE_ID = "2e6dc466-5772-81b5-8cdb-e7e08c8348e3";
export const AD_CHECKIN_DATABASE_ID = "388dc466-5772-809a-93a7-f7b5326940ed";

export type HubRecord = {
  pageId: string | null;
  url: string | null;
  name: string;
  clientCode: string | null;
  stage: string | null;
  status: string | null;
  defcon: string | null;
  trade: string | null;
  offer: string | null;
  serviceArea: string | null;
  adSpendDay: string | null;
  adPerformance: string | null;
  cashCollected: number | null;
  billingStatus: string | null;
  metaAdAccount: string | null;
  statSheetUrl: string | null;
  launchDate: string | null;
  endDate: string | null;
  churnReason: string | null;
  contractLabel: string | null;
  csmName: string | null;
  driveUrl: string | null;
  renewalDate: string | null;
  retainer: number | null;
  upsellAmount: number | null;
  upgraded: string | null;
  responsiveness: string | null;
  billingDate: string | null;
};

export type CheckinRecord = {
  pageId: string | null;
  url: string | null;
  clientName: string;
  hubPageIds: string[];
  status: string | null;
  notes: string | null;
  solution: string | null;
  actionStatus: string | null;
  lastCheckin: string | null;
  creativeRefresh: string | null;
  metaTrackerUrl: string | null;
  adSpendDay: string | null;
};

type NotionPage = {
  id?: string;
  url?: string;
  properties?: Record<string, NotionProperty>;
};

type NotionProperty = {
  type?: string;
  title?: { plain_text?: string }[];
  rich_text?: { plain_text?: string }[];
  select?: { name?: string } | null;
  status?: { name?: string } | null;
  number?: number | null;
  url?: string | null;
  date?: { start?: string } | null;
  relation?: { id?: string }[];
  formula?: { type?: string; string?: string | null; number?: number | null };
  rollup?: { type?: string; number?: number | null; array?: NotionProperty[] };
};

function textValue(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  const text = stripHtml(String(value));
  return text || null;
}

function numberValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function dateValue(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return null;
}

function propText(prop: NotionProperty | undefined): string | null {
  if (!prop) return null;
  if (prop.type === "title") return textValue((prop.title ?? []).map((item) => item.plain_text ?? "").join(""));
  if (prop.type === "rich_text") return textValue((prop.rich_text ?? []).map((item) => item.plain_text ?? "").join(""));
  if (prop.type === "select") return textValue(prop.select?.name);
  if (prop.type === "status") return textValue(prop.status?.name);
  if (prop.type === "number") return prop.number == null ? null : String(prop.number);
  if (prop.type === "url") return textValue(prop.url);
  if (prop.type === "date") return dateValue(prop.date?.start);
  if (prop.type === "formula") {
    if (prop.formula?.type === "number") return prop.formula.number == null ? null : String(prop.formula.number);
    return textValue(prop.formula?.string);
  }
  if (prop.type === "rollup") {
    if (prop.rollup?.type === "number") return prop.rollup.number == null ? null : String(prop.rollup.number);
    if (prop.rollup?.array) return textValue(prop.rollup.array.map((item) => propText(item)).filter(Boolean).join(", "));
  }
  return null;
}

function relationIds(prop: NotionProperty | undefined, fallback: unknown): string[] {
  if (prop?.type === "relation") {
    return (prop.relation ?? []).map((item) => notionPageId(item.id)).filter((id): id is string => Boolean(id));
  }
  const raw = fallback;
  let values: unknown[] = [];
  if (Array.isArray(raw)) values = raw;
  else if (typeof raw === "string" && raw.trim().startsWith("[")) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) values = parsed;
    } catch {
      values = [raw];
    }
  } else if (raw) values = [raw];
  return values.map((item) => notionPageId(String(item))).filter((id): id is string => Boolean(id));
}

export function hubFromUnknown(row: Record<string, unknown>): HubRecord | null {
  const properties = (row.properties ?? null) as Record<string, NotionProperty> | null;
  const name = stripHtml(
    properties ? propText(properties.Client) ?? "" : textValue(row.Client) ?? "",
  );
  if (!name) return null;
  const url = safeHttpUrl(properties ? row.url : row.url) ?? safeHttpUrl(row.url);
  return {
    pageId: notionPageId(String(row.id ?? url ?? "")),
    url,
    name,
    clientCode: properties ? propText(properties["Client ID"]) : textValue(row["Client ID"]),
    stage: properties ? propText(properties.Stage) : textValue(row.Stage),
    status: properties ? propText(properties.Status) : textValue(row.Status),
    defcon: properties ? propText(properties.DEFCON) : textValue(row.DEFCON),
    trade: properties ? propText(properties.Trade) : textValue(row.Trade),
    offer: properties ? propText(properties.Offer) : textValue(row.Offer),
    serviceArea: properties ? propText(properties["Service Area"]) : textValue(row["Service Area"]),
    adSpendDay: properties ? propText(properties["Ad Spend/Day"]) : textValue(row["Ad Spend/Day"]),
    adPerformance: properties ? propText(properties["Ad Performance"]) : textValue(row["Ad Performance"]),
    cashCollected: properties
      ? numberValue(properties["Cash Collected"]?.number ?? propText(properties["Cash Collected"]))
      : numberValue(row["Cash Collected"]),
    billingStatus: properties ? propText(properties["Billing Status"]) : textValue(row["Billing Status"]),
    metaAdAccount: properties ? propText(properties["Meta Ad Account"]) : textValue(row["Meta Ad Account"]),
    statSheetUrl: safeHttpUrl(properties ? propText(properties["Stat Sheet"]) : row["Stat Sheet"]),
    launchDate: properties
      ? dateValue(properties["Launch Date"]?.date?.start ?? propText(properties["Launch Date"]))
      : dateValue(row["date:Launch Date:start"] ?? row["Launch Date"]),
    endDate: properties
      ? dateValue(properties["End Date"]?.date?.start ?? propText(properties["End Date"]))
      : dateValue(row["date:End Date:start"] ?? row["End Date"]),
    churnReason: properties ? propText(properties["Churn Reason"]) : textValue(row["Churn Reason"]),
    contractLabel: properties ? propText(properties.Contract) : textValue(row.Contract),
    csmName: properties ? propText(properties.CSM) : textValue(row.CSM),
    driveUrl: safeHttpUrl(properties ? propText(properties["Client Drive"]) : row["Client Drive"]),
    renewalDate: properties
      ? dateValue(properties["Renewal Date"]?.date?.start ?? propText(properties["Renewal Date"]))
      : dateValue(row["date:Renewal Date:start"] ?? row["Renewal Date"]),
    retainer: properties
      ? numberValue(properties.Retainer?.number ?? propText(properties.Retainer))
      : numberValue(row.Retainer),
    upsellAmount: properties
      ? numberValue(properties.Upsells?.number ?? propText(properties.Upsells))
      : numberValue(row.Upsells),
    upgraded: properties ? propText(properties.Upgraded) : textValue(row.Upgraded),
    responsiveness: properties ? propText(properties.Responsiveness) : textValue(row.Responsiveness),
    billingDate: properties ? propText(properties["Billing Date"]) : textValue(row["Billing Date"]),
  };
}

export function checkinFromUnknown(row: Record<string, unknown>): CheckinRecord | null {
  const properties = (row.properties ?? null) as Record<string, NotionProperty> | null;
  const clientName = stripHtml(
    properties
      ? propText(properties["Client / Ad Account"]) ?? ""
      : textValue(row["Client / Ad Account"]) ?? "",
  );
  const url = safeHttpUrl(row.url);
  const pageId = notionPageId(String(row.id ?? url ?? ""));
  if (!clientName && !pageId) return null;
  return {
    pageId,
    url,
    clientName: clientName || "Untitled check-in",
    hubPageIds: relationIds(properties?.["Client Hub"], row["Client Hub"]),
    status: properties ? propText(properties.Status) : textValue(row.Status),
    notes: properties ? propText(properties.Notes) : textValue(row.Notes),
    solution: properties ? propText(properties.Solution) : textValue(row.Solution),
    actionStatus: properties ? propText(properties["Action/Status"]) : textValue(row["Action/Status"]),
    lastCheckin: properties
      ? dateValue(properties["Last Check-in"]?.date?.start ?? propText(properties["Last Check-in"]))
      : dateValue(row["date:Last Check-in:start"] ?? row["Last Check-in"]),
    creativeRefresh: properties
      ? propText(properties["Creative Refresh Needed"])
      : textValue(row["Creative Refresh Needed"]),
    metaTrackerUrl: safeHttpUrl(properties ? propText(properties["Meta Tracker"]) : row["Meta Tracker"]),
    adSpendDay: properties ? propText(properties["Ad Spend/Day"]) : textValue(row["Ad Spend/Day"]),
  };
}

async function queryDatabase(databaseId: string): Promise<NotionPage[]> {
  const token = process.env.NOTION_TOKEN?.trim() ?? "";
  if (!token) throw new Error("NOTION_TOKEN is not configured");
  const rows: NotionPage[] = [];
  let cursor: string | undefined;
  do {
    const response = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "Notion-Version": "2022-06-28",
      },
      body: JSON.stringify({ start_cursor: cursor, page_size: 100 }),
      cache: "no-store",
    });
    const body = (await response.json()) as {
      results?: NotionPage[];
      has_more?: boolean;
      next_cursor?: string | null;
      message?: string;
    };
    if (!response.ok) {
      throw new Error(body.message || `Notion query failed (${response.status})`);
    }
    rows.push(...(body.results ?? []));
    cursor = body.has_more ? body.next_cursor ?? undefined : undefined;
  } while (cursor);
  return rows;
}

export async function fetchLiveNotion(): Promise<{ hub: HubRecord[]; checkins: CheckinRecord[]; checkinError: string | null }> {
  const hubPages = await queryDatabase(CLIENT_HUB_DATABASE_ID);
  let checkinPages: NotionPage[] = [];
  let checkinError: string | null = null;
  try {
    checkinPages = await queryDatabase(AD_CHECKIN_DATABASE_ID);
  } catch (error) {
    checkinError = error instanceof Error ? error.message : "Ad Check-in Tracker could not be read";
  }
  return {
    hub: hubPages.map((page) => hubFromUnknown(page as unknown as Record<string, unknown>)).filter((row): row is HubRecord => row != null),
    checkins: checkinPages
      .map((page) => checkinFromUnknown(page as unknown as Record<string, unknown>))
      .filter((row): row is CheckinRecord => row != null),
    checkinError,
  };
}
