import { sql } from "./db";
import { addDays, yesterdayInZone } from "./format";
import { campaignNameIsCgf } from "./cgf";
import { cplHealth } from "./health";
import { HIDDEN_META_ACCOUNT_IDS } from "./names";
import { ensureSeeded } from "./seed";
import { accountStats } from "./store";
import { assignTiers, isConsolidated, type TieredAd } from "./tiers";
import type {
  AccountRow,
  ClientRow,
  DailyRow,
  Health,
  Lifecycle,
  SyncInfo,
  WindowKey,
  WindowMetrics,
} from "./types";

type ClientDb = {
  id: string;
  slug: string;
  name: string;
  stage: string;
  cpl_target_low: string | number;
  cpl_target_high: string | number;
  amber_cpl: string | number;
  lifecycle: string | null;
  hub_status: string | null;
  defcon: string | null;
  trade: string | null;
  offer: string | null;
  service_area: string | null;
  ad_spend_day: string | null;
  ad_performance: string | null;
  cash_collected: string | number | null;
  billing_status: string | null;
  notion_url: string | null;
  stat_sheet_url: string | null;
  meta_tracker_url: string | null;
  checkin_notes: string | null;
  checkin_at: string | Date | null;
  checkin_status: string | null;
  client_code: string | null;
  launch_date: string | Date | null;
};

type AccountDb = {
  id: string;
  client_id: string | null;
  meta_account_id: string;
  name: string;
  display_name: string | null;
  currency: string;
  timezone: string;
  shown_as: string;
  hidden: boolean;
};

type InsightDb = {
  date: string | Date;
  grain: string;
  entity_id: string;
  account_id: string;
  campaign_id: string | null;
  ad_id: string | null;
  spend: string | number;
  impressions: string | number;
  clicks: string | number;
  leads_form: string | number;
  leads_website: string | number;
  messaging_starts: string | number;
};

function num(value: string | number | null | undefined): number {
  return Number(value ?? 0);
}

function isoDate(value: string | Date): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function asLifecycle(value: string | null | undefined): Lifecycle {
  if (value === "active" || value === "onboarding" || value === "paused" || value === "churned" || value === "unmatched") {
    return value;
  }
  return "unmatched";
}

function mapClient(row: ClientDb): ClientRow {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    stage: row.stage,
    cplTargetLow: num(row.cpl_target_low),
    cplTargetHigh: num(row.cpl_target_high),
    amberCpl: num(row.amber_cpl),
    lifecycle: asLifecycle(row.lifecycle),
    hubStatus: row.hub_status,
    defcon: row.defcon,
    trade: row.trade,
    offer: row.offer,
    serviceArea: row.service_area,
    adSpendDay: row.ad_spend_day,
    adPerformance: row.ad_performance,
    cashCollected: row.cash_collected == null ? null : num(row.cash_collected),
    billingStatus: row.billing_status,
    notionUrl: row.notion_url,
    statSheetUrl: row.stat_sheet_url,
    metaTrackerUrl: row.meta_tracker_url,
    checkinNotes: row.checkin_notes,
    checkinAt: row.checkin_at ? isoDate(row.checkin_at) : null,
    checkinStatus: row.checkin_status,
    clientCode: row.client_code,
    launchDate: row.launch_date ? isoDate(row.launch_date) : null,
  };
}

function cgfLaunchDate(value: string | null): string | null {
  if (!value || value < "2010-01-01") return null;
  return value;
}

function sinceLaunch<T extends { date: string }>(rows: T[], launchDate: string | null): T[] {
  const start = cgfLaunchDate(launchDate);
  return start ? rows.filter((row) => row.date >= start) : rows;
}

function mapAccount(row: AccountDb): AccountRow {
  return {
    id: row.id,
    clientId: row.client_id,
    metaAccountId: row.meta_account_id,
    name: row.name,
    displayName: row.display_name,
    currency: row.currency,
    timezone: row.timezone,
    shownAs: row.shown_as === "manual" || row.shown_as === "hidden" ? row.shown_as : "auto",
    hidden: Boolean(row.hidden) || row.shown_as === "hidden",
  };
}

function mapInsight(row: InsightDb): DailyRow {
  return {
    date: isoDate(row.date),
    grain: row.grain,
    entityId: row.entity_id,
    accountId: row.account_id,
    campaignId: row.campaign_id,
    adId: row.ad_id,
    spend: num(row.spend),
    impressions: num(row.impressions),
    clicks: num(row.clicks),
    leadsForm: num(row.leads_form),
    leadsWebsite: num(row.leads_website),
    messagingStarts: num(row.messaging_starts),
  };
}

export async function ready(): Promise<void> {
  await ensureSeeded();
  const { startSyncScheduler } = await import("./scheduler");
  startSyncScheduler();
}

export async function getSyncInfo(): Promise<SyncInfo> {
  await ready();
  const rows = await sql<{
    finished_at: string | Date | null;
    window_end: string | Date | null;
    source: string;
    status: string;
    message: string | null;
  }>("select finished_at, window_end, source, status, message from sync_runs order by finished_at desc nulls last limit 1");
  const row = rows[0];
  const stats = await accountStats();
  const source = row?.source;
  return {
    lastSyncedAt: row?.finished_at ? new Date(row.finished_at).toISOString() : null,
    windowEnd: row?.window_end ? isoDate(row.window_end) : yesterdayInZone("America/Toronto"),
    source:
      source === "meta" || source === "notion" || source === "snapshot" || source === "ingest" ? source : stats.accountCount > 0 ? "snapshot" : null,
    status: row?.status ?? null,
    message: row?.message ?? null,
    tokenConfigured: Boolean(process.env.META_ACCESS_TOKEN?.trim()),
    notionConfigured: Boolean(process.env.NOTION_TOKEN?.trim()),
    accountCount: stats.accountCount,
    matchedCount: stats.matchedCount,
    metaConnected: Boolean(process.env.META_ACCESS_TOKEN?.trim()) || stats.accountCount > 0,
  };
}

export async function listClients(): Promise<ClientRow[]> {
  await ready();
  const rows = await sql<ClientDb>("select * from clients order by name");
  return rows
    .map(mapClient)
    .filter((client) => client.lifecycle !== "unmatched" && !/dont use/i.test(client.name));
}

export async function listAccounts(): Promise<AccountRow[]> {
  await ready();
  const rows = await sql<AccountDb>("select * from ad_accounts order by name");
  return rows.map(mapAccount).filter((account) => !HIDDEN_META_ACCOUNT_IDS.has(account.metaAccountId));
}

async function loadInsights(grain: string, accountIds: string[], start: string, end: string): Promise<DailyRow[]> {
  if (accountIds.length === 0) return [];
  const rows = await sql<InsightDb>(
    `select * from insight_daily
     where grain = $1 and account_id = any($2::text[]) and date >= $3 and date <= $4`,
    [grain, accountIds, start, end],
  );
  return rows.map(mapInsight);
}

function sumRows(rows: DailyRow[]) {
  return rows.reduce(
    (acc, row) => {
      acc.spend += row.spend;
      acc.leadsForm += row.leadsForm;
      acc.leadsWebsite += row.leadsWebsite;
      acc.messagingStarts += row.messagingStarts;
      acc.impressions += row.impressions;
      acc.clicks += row.clicks;
      return acc;
    },
    { spend: 0, leadsForm: 0, leadsWebsite: 0, messagingStarts: 0, impressions: 0, clicks: 0 },
  );
}

function metricsFor(
  key: WindowKey,
  label: string,
  start: string,
  end: string,
  rows: DailyRow[],
): WindowMetrics {
  const totals = sumRows(rows.filter((row) => row.date >= start && row.date <= end));
  const leads = totals.leadsForm + totals.leadsWebsite;
  return {
    key,
    label,
    start,
    end,
    spend: totals.spend,
    leads,
    leadsForm: totals.leadsForm,
    leadsWebsite: totals.leadsWebsite,
    messagingStarts: totals.messagingStarts,
    impressions: totals.impressions,
    clicks: totals.clicks,
    cpl: leads > 0 ? totals.spend / leads : null,
    ctr: totals.impressions > 0 ? totals.clicks / totals.impressions : null,
  };
}

function windowBounds(end: string) {
  return {
    max: { start: addDays(end, -364), end, label: "Max" },
    "30d": { start: addDays(end, -29), end, label: "30 days" },
    "14d": { start: addDays(end, -13), end, label: "14 days" },
    "7d": { start: addDays(end, -6), end, label: "7 days" },
    yesterday: { start: end, end, label: "Yesterday" },
  } as const;
}

export type ClientCard = {
  client: ClientRow;
  accounts: AccountRow[];
  currency: string;
  windowEnd: string;
  health: Health;
  windows: Record<"30d" | "14d" | "7d", WindowMetrics>;
  pausedSpend30: number;
  spend7: number;
};

export type ReportsPayload = {
  sync: SyncInfo;
  cards: ClientCard[];
  onboarding: ClientCard[];
  paused: ClientCard[];
  churned: ClientCard[];
  unmatched: ClientCard[];
  noSpend: {
    client: ClientRow;
    reason: string;
    accounts: AccountRow[];
  }[];
  noAccount: ClientRow[];
  jump: { slug: string; name: string }[];
};

export async function getReportsPayload(): Promise<ReportsPayload> {
  await ready();
  const [clients, accounts, sync] = await Promise.all([listClients(), listAccounts(), getSyncInfo()]);
  const visibleAccounts = accounts.filter(
    (account) => !account.hidden && account.shownAs !== "hidden" && account.metaAccountId !== "1384183329435078",
  );
  const cards: ClientCard[] = [];
  const onboarding: ClientCard[] = [];
  const paused: ClientCard[] = [];
  const churned: ClientCard[] = [];
  const unmatched: ClientCard[] = [];
  const noSpend: ReportsPayload["noSpend"] = [];
  const noAccount: ClientRow[] = [];

  for (const client of clients) {
    const clientAccounts = visibleAccounts.filter((account) => account.clientId === client.id);
    if (clientAccounts.length === 0) {
      if (client.lifecycle !== "unmatched") noAccount.push(client);
      continue;
    }
    const windowEnd = clientAccounts
      .map((account) => yesterdayInZone(account.timezone))
      .sort()
      .at(-1)!;
    const start = addDays(windowEnd, -364);
    const accountIds = clientAccounts.map((account) => account.id);
    const [accountDaysRaw, campaigns] = await Promise.all([
      loadInsights("account", accountIds, start, windowEnd),
      sql<{ id: string; account_id: string; status: string; name: string }>(
        `select id, account_id, status, name from campaigns where account_id = any($1::text[])`,
        [accountIds],
      ),
    ]);
    const cgfIds = new Set(campaigns.filter((campaign) => campaignNameIsCgf(campaign.name)).map((campaign) => campaign.id));
    const campaignDaysRaw = await loadInsights("campaign", accountIds, start, windowEnd);
    const accountDays = cgfIds.size > 0
      ? campaignDaysRaw.filter((row) => row.campaignId != null && cgfIds.has(row.campaignId))
      : sinceLaunch(accountDaysRaw, client.launchDate);
    const pausedIds = new Set(campaigns.filter((c) => c.status !== "ACTIVE").map((c) => c.id));
    const campaignDays = (cgfIds.size > 0
      ? campaignDaysRaw.filter((row) => row.date >= addDays(windowEnd, -29) && row.campaignId != null && cgfIds.has(row.campaignId))
      : sinceLaunch(campaignDaysRaw.filter((row) => row.date >= addDays(windowEnd, -29)), client.launchDate));
    const pausedSpend30 = sumRows(
      campaignDays.filter((row) => row.campaignId && pausedIds.has(row.campaignId)),
    ).spend;
    const bounds = windowBounds(windowEnd);
    const windows = {
      "30d": metricsFor("30d", "30 days", bounds["30d"].start, bounds["30d"].end, accountDays),
      "14d": metricsFor("14d", "14 days", bounds["14d"].start, bounds["14d"].end, accountDays),
      "7d": metricsFor("7d", "7 days", bounds["7d"].start, bounds["7d"].end, accountDays),
    };
    const card: ClientCard = {
      client,
      accounts: clientAccounts,
      currency: clientAccounts[0].currency,
      windowEnd,
      health: cplHealth(windows["7d"].spend, windows["7d"].leads, client.cplTargetHigh, client.amberCpl),
      windows,
      pausedSpend30,
      spend7: windows["7d"].spend,
    };
    if (windows["30d"].spend <= 0 && pausedSpend30 <= 0) {
      const hasActive = campaigns.some((c) => c.status === "ACTIVE");
      noSpend.push({
        client,
        reason: hasActive ? "active campaigns, $0 spend" : "waiting on Meta spend sync",
        accounts: clientAccounts,
      });
    }
    if (client.lifecycle === "onboarding") onboarding.push(card);
    else if (client.lifecycle === "paused") paused.push(card);
    else if (client.lifecycle === "churned") churned.push(card);
    else if (client.lifecycle === "unmatched") unmatched.push(card);
    else cards.push(card);
  }

  const bySpend = (a: ClientCard, b: ClientCard) => b.spend7 - a.spend7 || a.client.name.localeCompare(b.client.name);
  cards.sort(bySpend);
  onboarding.sort(bySpend);
  paused.sort(bySpend);
  churned.sort(bySpend);
  unmatched.sort(bySpend);
  return {
    sync,
    cards,
    onboarding,
    paused,
    churned,
    unmatched,
    noSpend,
    noAccount,
    jump: clients
      .filter((client) => client.lifecycle !== "unmatched")
      .map((client) => ({ slug: client.slug, name: client.name })),
  };
}

export type AgencyBlock = {
  currency: string;
  windowEnd: string;
  windows: Record<"max" | "30d" | "14d" | "7d", WindowMetrics>;
  daily: { date: string; spend: number; leads: number }[];
  clients: {
    slug: string;
    name: string;
    spend: number;
    leads: number;
    cpl: number | null;
    health: Health;
    target: number;
  }[];
  campaigns: {
    id: string;
    name: string;
    client: string;
    account: string;
    spend: number;
    leads: number;
    cpl: number | null;
    topAdShare: number;
  }[];
  cplBars: { name: string; cpl: number; target: number; health: Health }[];
};

export async function getAgencyBlocks(): Promise<AgencyBlock[]> {
  const reports = await getReportsPayload();
  const currencies = [...new Set(reports.cards.map((card) => card.currency))].sort();
  const blocks: AgencyBlock[] = [];
  for (const currency of currencies) {
    const cards = reports.cards.filter((card) => card.currency === currency);
    const windowEnd = cards.map((card) => card.windowEnd).sort().at(-1) ?? yesterdayInZone("America/Toronto");
    const accountIds = cards.flatMap((card) => card.accounts.map((account) => account.id));
    const start = addDays(windowEnd, -364);
    const launchByAccount = new Map(cards.flatMap((card) => card.accounts.map((account) => [account.id, card.client.launchDate] as const)));
    const accountDays = (await loadInsights("account", accountIds, start, windowEnd)).filter((row) => {
      const launch = launchByAccount.get(row.accountId);
      return !launch || launch < "2010-01-01" || row.date >= launch;
    });
    const bounds = windowBounds(windowEnd);
    const windows = {
      max: metricsFor("max", "Max", bounds.max.start, bounds.max.end, accountDays),
      "30d": metricsFor("30d", "30 days", bounds["30d"].start, bounds["30d"].end, accountDays),
      "14d": metricsFor("14d", "14 days", bounds["14d"].start, bounds["14d"].end, accountDays),
      "7d": metricsFor("7d", "7 days", bounds["7d"].start, bounds["7d"].end, accountDays),
    };
    const dailyMap = new Map<string, { spend: number; leads: number }>();
    for (const day of accountDays.filter((row) => row.date >= bounds["30d"].start)) {
      const current = dailyMap.get(day.date) ?? { spend: 0, leads: 0 };
      current.spend += day.spend;
      current.leads += day.leadsForm + day.leadsWebsite;
      dailyMap.set(day.date, current);
    }
    const daily = [...dailyMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, value]) => ({ date, ...value }));
    const clients = cards.map((card) => ({
      slug: card.client.slug,
      name: card.client.name,
      spend: card.windows["7d"].spend,
      leads: card.windows["7d"].leads,
      cpl: card.windows["7d"].cpl,
      health: card.health,
      target: card.client.cplTargetHigh,
    }));
    const campaignDays = (await loadInsights("campaign", accountIds, bounds["7d"].start, bounds["7d"].end)).filter((row) => {
      const launch = launchByAccount.get(row.accountId);
      return !launch || launch < "2010-01-01" || row.date >= launch;
    });
    const adDays = (await loadInsights("ad", accountIds, bounds["7d"].start, bounds["7d"].end)).filter((row) => {
      const launch = launchByAccount.get(row.accountId);
      return !launch || launch < "2010-01-01" || row.date >= launch;
    });
    const campaignRows = await sql<{ id: string; name: string; account_id: string; status: string }>(
      `select id, name, account_id, status from campaigns where account_id = any($1::text[])`,
      [accountIds],
    );
    const accountName = new Map(
      cards.flatMap((card) => card.accounts.map((account) => [account.id, account.displayName || account.name] as const)),
    );
    const campaigns = campaignRows
      .filter((campaign) => campaign.status === "ACTIVE")
      .map((campaign) => {
        const rows = campaignDays.filter((row) => row.entityId === campaign.id);
        const totals = sumRows(rows);
        const leads = totals.leadsForm + totals.leadsWebsite;
        const ads = adDays.filter((row) => row.campaignId === campaign.id);
        const byAd = new Map<string, number>();
        for (const ad of ads) byAd.set(ad.entityId, (byAd.get(ad.entityId) ?? 0) + ad.spend);
        const top = Math.max(0, ...byAd.values());
        const card = cards.find((item) => item.accounts.some((account) => account.id === campaign.account_id));
        return {
          id: campaign.id,
          name: campaign.name,
          client: card?.client.name ?? "",
          account: accountName.get(campaign.account_id) ?? "",
          spend: totals.spend,
          leads,
          cpl: leads > 0 ? totals.spend / leads : null,
          topAdShare: totals.spend > 0 ? top / totals.spend : 0,
        };
      })
      .filter((campaign) => campaign.spend > 0)
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 25);
    blocks.push({
      currency,
      windowEnd,
      windows,
      daily,
      clients,
      campaigns,
      cplBars: clients
        .filter((client) => client.cpl != null)
        .map((client) => ({
          name: client.name,
          cpl: client.cpl ?? 0,
          target: client.target,
          health: client.health,
        })),
    });
  }
  return blocks;
}

export type QuickView = {
  client: ClientRow;
  accounts: AccountRow[];
  currency: string;
  windowEnd: string;
  health: Health;
  windows: WindowMetrics[];
  daily: { date: string; spend: number; leads: number }[];
  campaigns: {
    id: string;
    name: string;
    spend: number;
    leads: number;
    cpl: number | null;
    share: number;
    adsDelivering: number;
    objective: string;
  }[];
  warnings: string[];
};

export async function getQuickView(slug: string): Promise<QuickView | null> {
  const report = await getClientReport(slug);
  if (!report) return null;
  return {
    client: report.client,
    accounts: report.accounts,
    currency: report.currency,
    windowEnd: report.windowEnd,
    health: report.health,
    windows: report.windows,
    daily: report.daily7,
    campaigns: report.campaigns7,
    warnings: report.warnings,
  };
}

export type ClientReport = {
  client: ClientRow;
  accounts: AccountRow[];
  currency: string;
  windowEnd: string;
  health: Health;
  windows: WindowMetrics[];
  prior7: WindowMetrics;
  prior23: WindowMetrics;
  daily30: { date: string; spend: number; leads: number; cpl: number | null }[];
  daily7: { date: string; spend: number; leads: number }[];
  trend: { label: string; spend: number; cpl: number | null }[];
  insights: string[];
  warnings: string[];
  tiers: Record<"30d" | "14d" | "7d", TieredAd[]>;
  campaigns7: QuickView["campaigns"];
  campaignBreakdown: {
    id: string;
    name: string;
    status: string;
    spend: number;
    leads: number;
    cpl: number | null;
    share: number;
    topAdShare: number;
    concentration: "Spread" | "Consolidated";
  }[];
  ads: TieredAd[];
  tierChanges: { name: string; from: string; to: string; spend30: number; spend7: number }[];
  months: { month: string; spend: number; leads: number; cpl: number | null }[];
  campaignHistory: {
    name: string;
    months: { month: string; spend: number; leads: number }[];
  }[];
  leadSources: { leads: number; form: number; website: number; messaging: number };
  clients: { slug: string; name: string }[];
  campaignScope: "cgf" | "launch";
  otherCampaigns: ClientReport["campaignBreakdown"];
  otherAds: TieredAd[];
};

export async function getClientReport(slug: string): Promise<ClientReport | null> {
  await ready();
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  const clients = await listClients();
  const client = clients.find((row) => row.slug === slug);
  if (!client) return null;
  const accounts = (await listAccounts()).filter(
    (account) =>
      account.clientId === client.id &&
      !account.hidden &&
      account.shownAs !== "hidden" &&
      account.metaAccountId !== "1384183329435078",
  );
  if (accounts.length === 0) {
    return {
      client,
      accounts,
      currency: "CAD",
      windowEnd: yesterdayInZone("America/Toronto"),
      health: "idle",
      windows: [],
      prior7: emptyWindow("7d", "Prior 7 days"),
      prior23: emptyWindow("30d", "Prior 23 days"),
      daily30: [],
      daily7: [],
      trend: [],
      insights: ["No ad account is shared for this client."],
      warnings: [],
      tiers: { "30d": [], "14d": [], "7d": [] },
      campaigns7: [],
      campaignBreakdown: [],
      ads: [],
      tierChanges: [],
      months: [],
      campaignHistory: [],
      leadSources: { leads: 0, form: 0, website: 0, messaging: 0 },
      clients: clients.filter((row) => row.lifecycle !== "unmatched").map((row) => ({ slug: row.slug, name: row.name })),
      campaignScope: "launch",
      otherCampaigns: [],
      otherAds: [],
    };
  }
  const windowEnd = accounts.map((account) => yesterdayInZone(account.timezone)).sort().at(-1)!;
  const accountIds = accounts.map((account) => account.id);
  const start = addDays(windowEnd, -364);
  const [accountDaysRaw, campaignDaysRaw, adDaysRaw, campaignRows, adRows] = await Promise.all([
    loadInsights("account", accountIds, start, windowEnd),
    loadInsights("campaign", accountIds, start, windowEnd),
    loadInsights("ad", accountIds, addDays(windowEnd, -29), windowEnd),
    sql<{ id: string; account_id: string; name: string; status: string; objective: string | null }>(
      `select id, account_id, name, status, objective from campaigns where account_id = any($1::text[])`,
      [accountIds],
    ),
    sql<{ id: string; campaign_id: string; name: string; status: string }>(
      `select id, campaign_id, name, status from ads where account_id = any($1::text[])`,
      [accountIds],
    ),
  ]);
  const cgfIds = new Set(campaignRows.filter((campaign) => campaignNameIsCgf(campaign.name)).map((campaign) => campaign.id));
  const useCgf = cgfIds.size > 0;
  const accountDays = useCgf
    ? campaignDaysRaw.filter((row) => row.campaignId != null && cgfIds.has(row.campaignId))
    : sinceLaunch(accountDaysRaw, client.launchDate);
  const campaignDays = useCgf
    ? campaignDaysRaw.filter((row) => row.campaignId != null && cgfIds.has(row.campaignId))
    : sinceLaunch(campaignDaysRaw, client.launchDate);
  const adDays = useCgf
    ? adDaysRaw.filter((row) => row.campaignId != null && cgfIds.has(row.campaignId))
    : sinceLaunch(adDaysRaw, client.launchDate);
  const otherCampaignDays = useCgf
    ? campaignDaysRaw.filter((row) => row.campaignId == null || !cgfIds.has(row.campaignId))
    : [];
  const otherAdDays = useCgf
    ? adDaysRaw.filter((row) => row.campaignId == null || !cgfIds.has(row.campaignId))
    : [];
  const bounds = windowBounds(windowEnd);
  const windows = (["max", "30d", "14d", "7d", "yesterday"] as const).map((key) =>
    metricsFor(key, bounds[key].label, bounds[key].start, bounds[key].end, accountDays),
  );
  const prior7 = metricsFor("7d", "Prior 7 days", addDays(windowEnd, -13), addDays(windowEnd, -7), accountDays);
  const prior23 = metricsFor("30d", "Prior 23 days", addDays(windowEnd, -29), addDays(windowEnd, -7), accountDays);
  const daily30 = daysIn(bounds["30d"].start, windowEnd).map((date) => {
    const rows = accountDays.filter((row) => row.date === date);
    const totals = sumRows(rows);
    const leads = totals.leadsForm + totals.leadsWebsite;
    return { date, spend: totals.spend, leads, cpl: leads > 0 ? totals.spend / leads : null };
  });
  const daily7 = daily30.slice(-7).map(({ date, spend, leads }) => ({ date, spend, leads }));
  const byKey = Object.fromEntries(windows.map((window) => [window.key, window])) as Record<WindowKey, WindowMetrics>;
  const trend = [
    { label: "Max", spend: byKey.max.spend, cpl: byKey.max.cpl },
    { label: "30d", spend: byKey["30d"].spend, cpl: byKey["30d"].cpl },
    { label: "14d", spend: byKey["14d"].spend, cpl: byKey["14d"].cpl },
    { label: "7d", spend: byKey["7d"].spend, cpl: byKey["7d"].cpl },
  ];

  const campaignName = new Map(campaignRows.map((row) => [row.id, row.name]));
  const adName = new Map(adRows.map((row) => [row.id, row.name]));
  const tiers = {
    "30d": tierAds(adDays, bounds["30d"].start, windowEnd, adName, campaignName),
    "14d": tierAds(adDays, bounds["14d"].start, windowEnd, adName, campaignName),
    "7d": tierAds(adDays, bounds["7d"].start, windowEnd, adName, campaignName),
  };

  const campaigns7 = campaignRows
    .filter((campaign) => campaign.status === "ACTIVE")
    .map((campaign) => {
      const rows = campaignDays.filter(
        (row) => row.entityId === campaign.id && row.date >= bounds["7d"].start && row.date <= windowEnd,
      );
      const totals = sumRows(rows);
      const leads = totals.leadsForm + totals.leadsWebsite;
      const ads = new Set(
        adDays
          .filter((row) => row.campaignId === campaign.id && row.date >= bounds["7d"].start && row.spend > 0)
          .map((row) => row.entityId),
      );
      return {
        id: campaign.id,
        name: campaign.name,
        spend: totals.spend,
        leads,
        cpl: leads > 0 ? totals.spend / leads : null,
        share: byKey["7d"].spend > 0 ? totals.spend / byKey["7d"].spend : 0,
        adsDelivering: ads.size,
        objective: campaign.objective?.includes("LEAD") ? "LEADS" : campaign.objective ?? "LEADS",
      };
    })
    .filter((campaign) => campaign.spend > 0)
    .sort((a, b) => b.spend - a.spend);

  const campaignBreakdown = campaignRows
    .map((campaign) => {
      const rows = campaignDays.filter(
        (row) => row.entityId === campaign.id && row.date >= bounds["30d"].start && row.date <= windowEnd,
      );
      const totals = sumRows(rows);
      const leads = totals.leadsForm + totals.leadsWebsite;
      const adSpend = new Map<string, number>();
      for (const ad of adDays.filter((row) => row.campaignId === campaign.id)) {
        adSpend.set(ad.entityId, (adSpend.get(ad.entityId) ?? 0) + ad.spend);
      }
      const spends = [...adSpend.values()];
      const top = Math.max(0, ...spends);
      return {
        id: campaign.id,
        name: campaign.name,
        status: campaign.status,
        spend: totals.spend,
        leads,
        cpl: leads > 0 ? totals.spend / leads : null,
        share: byKey["30d"].spend > 0 ? totals.spend / byKey["30d"].spend : 0,
        topAdShare: totals.spend > 0 ? top / totals.spend : 0,
        concentration: isConsolidated(spends) ? ("Consolidated" as const) : ("Spread" as const),
      };
    })
    .filter((campaign) => campaign.spend > 0)
    .sort((a, b) => b.spend - a.spend);

  const warnings: string[] = [];
  for (const campaign of campaignBreakdown.filter((row) => row.concentration === "Consolidated")) {
    const topAd = tiers["30d"].find((ad) => ad.campaignId === campaign.id);
    warnings.push(
      `Consolidation to review: ${topAd?.name ?? "Top ad"} has ${Math.round(campaign.topAdShare * 100)}% of ${campaign.name} spend while other ads also delivered. This is a review note, not proof of fatigue.`,
    );
  }
  if (byKey["7d"].spend > 0 && byKey["7d"].leads === 0) {
    warnings.push("Spend with 0 leads in the last 7 complete days.");
  }

  const insights: string[] = [];
  if (byKey["7d"].cpl != null && prior23.cpl != null && prior23.cpl > 0) {
    const change = ((byKey["7d"].cpl - prior23.cpl) / prior23.cpl) * 100;
    insights.push(
      `7-day CPL is ${Math.abs(change).toFixed(0)}% ${change >= 0 ? "higher" : "lower"} than the prior 23 days (${byKey["7d"].cpl.toFixed(2)} vs ${prior23.cpl.toFixed(2)}).`,
    );
  } else if (byKey["7d"].spend > 0 && byKey["7d"].leads === 0) {
    insights.push("Last 7 days spent with no leads, so CPL cannot be compared with the prior 23 days.");
  }
  const tier30 = new Map(tiers["30d"].map((ad) => [ad.id, ad.tier]));
  const shifts = tiers["7d"].filter((ad) => tier30.get(ad.id) && tier30.get(ad.id) !== ad.tier);
  if (shifts.length > 0) {
    insights.push(`${shifts.length} ad${shifts.length === 1 ? "" : "s"} changed SOP 019 tier between the 30-day and 7-day windows.`);
  }
  const dry = campaigns7.filter((campaign) => campaign.spend > 0 && campaign.leads === 0);
  if (dry.length > 0) {
    insights.push(`${dry.map((campaign) => campaign.name).join(", ")} spent in the last 7 days with 0 leads.`);
  }
  if (insights.length === 0) insights.push("No major CPL, tier, or zero-lead changes in the current windows.");

  const tierChanges = tiers["7d"]
    .map((ad) => {
      const previous = tier30.get(ad.id);
      const spend30 = tiers["30d"].find((row) => row.id === ad.id)?.spend ?? 0;
      return previous && previous !== ad.tier
        ? { name: ad.name, from: previous, to: ad.tier, spend30, spend7: ad.spend }
        : null;
    })
    .filter((row): row is NonNullable<typeof row> => row != null);

  const monthMap = new Map<string, { spend: number; leads: number }>();
  for (const row of accountDays) {
    const month = row.date.slice(0, 7);
    const current = monthMap.get(month) ?? { spend: 0, leads: 0 };
    current.spend += row.spend;
    current.leads += row.leadsForm + row.leadsWebsite;
    monthMap.set(month, current);
  }
  const months = [...monthMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, value]) => ({
      month,
      spend: value.spend,
      leads: value.leads,
      cpl: value.leads > 0 ? value.spend / value.leads : null,
    }));

  const campaignHistory = campaignRows.map((campaign) => {
    const map = new Map<string, { spend: number; leads: number }>();
    for (const row of campaignDays.filter((item) => item.entityId === campaign.id)) {
      const month = row.date.slice(0, 7);
      const current = map.get(month) ?? { spend: 0, leads: 0 };
      current.spend += row.spend;
      current.leads += row.leadsForm + row.leadsWebsite;
      map.set(month, current);
    }
    return {
      name: campaign.name,
      months: [...map.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, value]) => ({ month, ...value })),
    };
  }).filter((campaign) => campaign.months.some((month) => month.spend > 0));

  const last30 = byKey["30d"];
  return {
    client,
    accounts,
    currency: accounts[0].currency,
    windowEnd,
    health: cplHealth(byKey["7d"].spend, byKey["7d"].leads, client.cplTargetHigh, client.amberCpl),
    windows,
    prior7,
    prior23,
    daily30,
    daily7,
    trend,
    insights,
    warnings,
    tiers,
    campaigns7,
    campaignBreakdown,
    ads: tiers["30d"],
    tierChanges,
    months,
    campaignHistory,
    leadSources: {
      leads: last30.leads,
      form: last30.leadsForm,
      website: last30.leadsWebsite,
      messaging: last30.messagingStarts,
    },
    clients: clients.filter((row) => row.lifecycle !== "unmatched").map((row) => ({ slug: row.slug, name: row.name })),
    campaignScope: useCgf ? "cgf" : "launch",
    otherCampaigns: otherCampaignDays.length === 0 ? [] : campaignRows
      .filter((campaign) => !cgfIds.has(campaign.id))
      .map((campaign) => {
        const rows = otherCampaignDays.filter((row) => row.entityId === campaign.id && row.date >= bounds["30d"].start && row.date <= windowEnd);
        const totals = sumRows(rows);
        const leads = totals.leadsForm + totals.leadsWebsite;
        return {
          id: campaign.id,
          name: campaign.name,
          status: campaign.status,
          spend: totals.spend,
          leads,
          cpl: leads > 0 ? totals.spend / leads : null,
          share: 0,
          topAdShare: 0,
          concentration: "Spread" as const,
        };
      })
      .filter((campaign) => campaign.spend > 0)
      .sort((a, b) => b.spend - a.spend),
    otherAds: otherAdDays.length === 0 ? [] : tierAds(otherAdDays, bounds["30d"].start, windowEnd, adName, campaignName),
  };
}

function emptyWindow(key: WindowKey, label: string): WindowMetrics {
  return {
    key,
    label,
    start: "",
    end: "",
    spend: 0,
    leads: 0,
    leadsForm: 0,
    leadsWebsite: 0,
    messagingStarts: 0,
    impressions: 0,
    clicks: 0,
    cpl: null,
    ctr: null,
  };
}

function daysIn(start: string, end: string): string[] {
  const out: string[] = [];
  let cursor = start;
  while (cursor <= end) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return out;
}

function tierAds(
  adDays: DailyRow[],
  start: string,
  end: string,
  adName: Map<string, string>,
  campaignName: Map<string, string>,
): TieredAd[] {
  const grouped = new Map<string, { spend: number; leads: number; impressions: number; clicks: number; campaignId: string }>();
  for (const row of adDays.filter((item) => item.date >= start && item.date <= end)) {
    const current = grouped.get(row.entityId) ?? {
      spend: 0,
      leads: 0,
      impressions: 0,
      clicks: 0,
      campaignId: row.campaignId ?? "",
    };
    current.spend += row.spend;
    current.leads += row.leadsForm + row.leadsWebsite;
    current.impressions += row.impressions;
    current.clicks += row.clicks;
    grouped.set(row.entityId, current);
  }
  const base = [...grouped.entries()]
    .filter(([, value]) => value.spend > 0)
    .map(([id, value]) => ({
      id,
      name: adName.get(id) ?? id,
      campaignId: value.campaignId,
      campaignName: campaignName.get(value.campaignId) ?? "",
      spend: value.spend,
      leads: value.leads,
      impressions: value.impressions,
      clicks: value.clicks,
      cpl: value.leads > 0 ? value.spend / value.leads : null,
      ctr: value.impressions > 0 ? value.clicks / value.impressions : null,
    }));
  return assignTiers(base);
}

export async function getMediaBoard() {
  await ready();
  const reports = await getReportsPayload();
  const items = await sql<{
    id: string;
    kind: string;
    title: string;
    detail: string | null;
    status: string;
    client_slug: string | null;
    sort_order: number;
  }>("select * from media_items order by kind, sort_order, created_at");

  const actNow = [];
  for (const card of reports.cards) {
    const cpl = card.windows["7d"].cpl;
    if (card.windows["7d"].spend > 0 && card.windows["7d"].leads === 0) {
      actNow.push({
        slug: card.client.slug,
        name: card.client.name,
        reason: `Spend with 0 leads over 7 days (${card.currency === "USD" ? "US$" : "$"}${card.windows["7d"].spend.toFixed(0)}).`,
        href: `/c/${card.client.slug}`,
      });
    } else if (cpl != null && cpl > card.client.cplTargetHigh * 2) {
      actNow.push({
        slug: card.client.slug,
        name: card.client.name,
        reason: `7-day CPL is more than 2× the ${card.client.cplTargetHigh} target.`,
        href: `/c/${card.client.slug}`,
      });
    }
    const report = await getClientReport(card.client.slug);
    for (const warning of report?.warnings.filter((text) => text.startsWith("Consolidation")) ?? []) {
      actNow.push({
        slug: card.client.slug,
        name: card.client.name,
        reason: warning,
        href: `/c/${card.client.slug}`,
      });
    }
  }

  return { actNow, items, sync: reports.sync };
}

export async function getAccountsPage() {
  await ready();
  const [clients, accounts] = await Promise.all([listClients(), listAccounts()]);
  const windowEnd = yesterdayInZone("America/Toronto");
  const start = addDays(windowEnd, -29);
  const spendRows = await sql<{ account_id: string; spend: string | number }>(
    `select account_id, coalesce(sum(spend),0) as spend
     from insight_daily
     where grain = 'account' and date >= $1 and date <= $2
     group by account_id`,
    [start, windowEnd],
  );
  const spend = new Map(spendRows.map((row) => [row.account_id, num(row.spend)]));
  return {
    clients,
    accounts: accounts.map((account) => ({
      ...account,
      spend30: spend.get(account.id) ?? 0,
      clientName: clients.find((client) => client.id === account.clientId)?.name ?? "",
      clientSlug: clients.find((client) => client.id === account.clientId)?.slug ?? "",
    })),
  };
}
