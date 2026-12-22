import { sql } from "./db";
import { addDays, yesterdayInZone } from "./format";

type SeedClient = {
  slug: string;
  name: string;
  stage: string;
  currency: "CAD" | "USD";
  timezone: string;
  targetLow: number;
  targetHigh: number;
  amber: number;
  accounts: { id: string; name: string }[];
  windows?: {
    max: [number, number];
    d30: [number, number];
    d14: [number, number];
    d7: [number, number];
    yesterday: [number, number];
  };
  paused30?: number;
  noSpend?: "no active campaigns" | "active campaigns, $0 spend";
  noAccount?: boolean;
  campaigns?: { name: string; share: number; leads: number; ads: number; status?: string }[];
};

const CLIENTS: SeedClient[] = [
  {
    slug: "marble-armour-usa",
    name: "Marble Armour USA",
    stage: "System Management",
    currency: "USD",
    timezone: "America/New_York",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [{ id: "1001001001", name: "Marble Armour USA" }],
    windows: {
      max: [23862, 824],
      d30: [14551, 406],
      d14: [6914, 201],
      d7: [3395, 109],
      yesterday: [521, 20],
    },
    campaigns: [
      { name: "Marble Armour | Leads | Florida", share: 0.21, leads: 25, ads: 15 },
      { name: "Marble Armour | Leads | California | Oct 9", share: 0.2, leads: 37, ads: 17 },
      { name: "Marble Armour | Leads | Utah", share: 0.2, leads: 18, ads: 3 },
      { name: "Marble Armour | Leads | Arizona | Oct 9", share: 0.2, leads: 10, ads: 3 },
      { name: "Marble Armour | Leads | Colorado", share: 0.19, leads: 19, ads: 3 },
    ],
  },
  {
    slug: "canadoor-systems",
    name: "Canadoor Systems",
    stage: "Program",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [{ id: "1001001002", name: "Canadoor Systems" }],
    windows: {
      max: [18420, 148],
      d30: [7649, 53],
      d14: [3516, 20],
      d7: [1765, 7],
      yesterday: [248, 1],
    },
    paused30: 351,
  },
  {
    slug: "mariposa-building-services",
    name: "Mariposa Building Services",
    stage: "System Management",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [
      { id: "1001001003", name: "Mariposa Building Services" },
      { id: "1001001013", name: "Mariposa Building Services" },
    ],
    windows: {
      max: [22110, 246],
      d30: [3203, 38],
      d14: [2476, 27],
      d7: [1421, 17],
      yesterday: [196, 2],
    },
    paused30: 5770,
  },
  {
    slug: "classico-autocare",
    name: "Classico Autocare",
    stage: "Program",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [{ id: "1001001004", name: "Classico Autocare" }],
    windows: {
      max: [9022, 41],
      d30: [2881, 0],
      d14: [2881, 0],
      d7: [1413, 0],
      yesterday: [188, 0],
    },
    paused30: 1339,
  },
  {
    slug: "big-red-home-comfort",
    name: "Big Red Home Comfort",
    stage: "Program",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [{ id: "1001001005", name: "Big Red Home Comfort" }],
    windows: {
      max: [16340, 172],
      d30: [5260, 50],
      d14: [2691, 23],
      d7: [1394, 11],
      yesterday: [174, 1],
    },
    paused30: 116,
  },
  {
    slug: "azlo-laser-welders",
    name: "AZLO Laser Welders",
    stage: "Pending",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [{ id: "1001001006", name: "AZLO Laser Welders" }],
    windows: {
      max: [12880, 390],
      d30: [4333, 143],
      d14: [2087, 59],
      d7: [1049, 21],
      yesterday: [142, 3],
    },
    paused30: 116,
  },
  {
    slug: "olive-tree-exteriors",
    name: "Olive Tree Exteriors",
    stage: "Program",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [{ id: "1001001007", name: "Olive Tree Exteriors" }],
    windows: {
      max: [7440, 168],
      d30: [1346, 30],
      d14: [1022, 11],
      d7: [880, 8],
      yesterday: [118, 1],
    },
    paused30: 1914,
  },
  {
    slug: "jl-industries",
    name: "JL Industries",
    stage: "Program",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [{ id: "1001001008", name: "JL Industries" }],
    windows: {
      max: [11950, 142],
      d30: [3011, 31],
      d14: [1408, 9],
      d7: [708, 5],
      yesterday: [96, 1],
    },
  },
  {
    slug: "atrium-denture-clinic",
    name: "Atrium Denture Clinic",
    stage: "System Management",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [{ id: "1001001009", name: "Atrium Denture Clinic" }],
    windows: {
      max: [8120, 340],
      d30: [2191, 91],
      d14: [1215, 48],
      d7: [599, 22],
      yesterday: [84, 3],
    },
  },
  {
    slug: "home-options-made-easy",
    name: "Home Options Made Easy",
    stage: "Program",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [{ id: "1001001010", name: "Home Options Made Easy" }],
    windows: {
      max: [6900, 92],
      d30: [1880, 24],
      d14: [980, 12],
      d7: [486, 6],
      yesterday: [62, 1],
    },
  },
  {
    slug: "cm-mobile-tire-service",
    name: "CM Mobile Tire Service",
    stage: "System Management",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [{ id: "1001001011", name: "CM Mobile Tire Service" }],
    windows: {
      max: [5400, 268],
      d30: [1420, 70],
      d14: [710, 35],
      d7: [344, 17],
      yesterday: [48, 2],
    },
  },
  {
    slug: "wb-plumbing",
    name: "W&B Plumbing",
    stage: "Program",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [{ id: "1001001012", name: "W&B Plumbing" }],
    windows: {
      max: [4100, 36],
      d30: [980, 4],
      d14: [640, 1],
      d7: [312, 0],
      yesterday: [41, 0],
    },
  },
  {
    slug: "fire-monitoring",
    name: "Fire Monitoring",
    stage: "System Management",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 120,
    targetHigh: 150,
    amber: 175,
    accounts: [{ id: "1001001014", name: "Fire Monitoring" }],
    windows: {
      max: [28600, 210],
      d30: [6120, 44],
      d14: [2980, 21],
      d7: [1510, 11],
      yesterday: [210, 2],
    },
  },
  {
    slug: "nuscape",
    name: "NuScape",
    stage: "Program",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 120,
    targetHigh: 150,
    amber: 175,
    accounts: [{ id: "1001001015", name: "NuScape" }],
    windows: {
      max: [19400, 128],
      d30: [4480, 29],
      d14: [2210, 14],
      d7: [1188, 7],
      yesterday: [166, 1],
    },
  },
  {
    slug: "northline-hvac",
    name: "Northline HVAC",
    stage: "On hold",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [{ id: "1001001016", name: "Northline HVAC" }],
    noSpend: "no active campaigns",
  },
  {
    slug: "cedar-ridge-roofing",
    name: "Cedar Ridge Roofing",
    stage: "Closed",
    currency: "USD",
    timezone: "America/New_York",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [{ id: "1001001017", name: "Cedar Ridge Roofing" }],
    noSpend: "active campaigns, $0 spend",
  },
  {
    slug: "harbour-city-glass",
    name: "Harbour City Glass",
    stage: "Pending",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [],
    noAccount: true,
  },
  {
    slug: "lakeside-windows",
    name: "Lakeside Windows",
    stage: "Program",
    currency: "CAD",
    timezone: "America/Toronto",
    targetLow: 50,
    targetHigh: 70,
    amber: 85,
    accounts: [],
    noAccount: true,
  },
];

function mulberry32(seed: number) {
  return function rand() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function distribute(total: number, days: number, seed: number, integer: boolean): number[] {
  if (days <= 0) return [];
  if (total <= 0) return Array.from({ length: days }, () => 0);
  const rand = mulberry32(seed);
  const weights = Array.from({ length: days }, () => 0.65 + rand() * 0.7);
  const sum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (total * w) / sum);
  if (!integer) {
    const rounded = raw.map((n) => Math.round(n * 100) / 100);
    const drift = Math.round((total - rounded.reduce((a, b) => a + b, 0)) * 100) / 100;
    rounded[rounded.length - 1] = Math.round((rounded[rounded.length - 1] + drift) * 100) / 100;
    return rounded;
  }
  const floored = raw.map((n) => Math.floor(n));
  let left = Math.round(total) - floored.reduce((a, b) => a + b, 0);
  const order = raw
    .map((n, i) => ({ i, frac: n - Math.floor(n) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < order.length && left > 0; k += 1) {
    floored[order[k].i] += 1;
    left -= 1;
  }
  return floored;
}

function splitRange(total: number, leads: number, days: string[], seed: number) {
  const spend = distribute(total, days.length, seed, false);
  const leadSeries = distribute(leads, days.length, seed + 17, true);
  return days.map((date, i) => ({ date, spend: spend[i], leads: leadSeries[i] }));
}

const SAMPLE_VERSION = "3";

export async function seedIfEmpty(): Promise<void> {
  const existing = await sql<{ n: string }>("select count(*)::text as n from clients");
  const source = await sql<{ value: string }>("select value from app_meta where key = 'data_source'");
  const version = await sql<{ value: string }>("select value from app_meta where key = 'sample_version'");
  if (Number(existing[0]?.n ?? 0) > 0 && !(source[0]?.value === "sample" && version[0]?.value !== SAMPLE_VERSION)) {
    return;
  }
  await seedSampleData();
}

export async function seedSampleData(): Promise<void> {
  await sql("delete from insight_daily");
  await sql("delete from ads");
  await sql("delete from campaigns");
  await sql("delete from ad_accounts");
  await sql("delete from clients");
  await sql("delete from media_items");
  await sql("delete from sync_runs");

  const windowEnd = yesterdayInZone("America/Toronto");

  for (const client of CLIENTS) {
    const clientId = `cli_${client.slug}`;
    await sql(
      `insert into clients (id, slug, name, stage, cpl_target_low, cpl_target_high, amber_cpl)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [clientId, client.slug, client.name, client.stage, client.targetLow, client.targetHigh, client.amber],
    );

    if (client.noAccount) continue;

    for (const [index, account] of client.accounts.entries()) {
      const accountId = `acc_${account.id}`;
      await sql(
        `insert into ad_accounts (id, client_id, meta_account_id, name, currency, timezone, shown_as, hidden)
         values ($1,$2,$3,$4,$5,$6,'auto',false)`,
        [accountId, clientId, account.id, account.name, client.currency, client.timezone],
      );

      if (client.noSpend === "no active campaigns") {
        await sql(
          `insert into campaigns (id, account_id, meta_campaign_id, name, status, objective)
           values ($1,$2,$3,$4,'PAUSED','OUTCOME_LEADS')`,
          [`cmp_${account.id}_paused`, accountId, `${account.id}91`, `${client.name} | Leads | Paused`],
        );
        continue;
      }

      if (client.noSpend === "active campaigns, $0 spend") {
        await sql(
          `insert into campaigns (id, account_id, meta_campaign_id, name, status, objective)
           values ($1,$2,$3,$4,'ACTIVE','OUTCOME_LEADS')`,
          [`cmp_${account.id}_idle`, accountId, `${account.id}92`, `${client.name} | Leads | Always on`],
        );
        continue;
      }

      if (!client.windows) continue;
      const share = client.accounts.length === 1 ? 1 : index === 0 ? 0.62 : 0.38;
      await writeAccountHistory(client, accountId, account.id, windowEnd, share);
    }
  }

  await seedMediaItems();
  await sql(
    `insert into sync_runs (id, started_at, finished_at, status, source, window_end, accounts_synced, message)
     values ($1, now(), now(), 'ok', 'sample', $2, $3, $4)`,
    [
      "sync_sample",
      windowEnd,
      CLIENTS.filter((c) => !c.noAccount).reduce((n, c) => n + c.accounts.length, 0),
      "Sample data for CGF Media clients. Connect META_ACCESS_TOKEN and sync for live Meta numbers.",
    ],
  );
  await sql(
    `insert into app_meta (key, value) values ('data_source', 'sample')
     on conflict (key) do update set value = excluded.value`,
  );
  await sql(
    `insert into app_meta (key, value) values ('sample_version', $1)
     on conflict (key) do update set value = excluded.value`,
    [SAMPLE_VERSION],
  );
}

async function writeAccountHistory(
  client: SeedClient,
  accountId: string,
  metaAccountId: string,
  windowEnd: string,
  share: number,
) {
  const windows = client.windows!;
  const scale = (pair: [number, number]): [number, number] => [
    Math.round(pair[0] * share * 100) / 100,
    Math.round(pair[1] * share),
  ];
  const max = scale(windows.max);
  const d30 = scale(windows.d30);
  const d14 = scale(windows.d14);
  const d7 = scale(windows.d7);
  const yesterday = scale(windows.yesterday);

  const days365 = Array.from({ length: 365 }, (_, i) => addDays(windowEnd, i - 364));
  const last30 = days365.slice(-30);
  const last14 = days365.slice(-14);
  const last7 = days365.slice(-7);
  const prior23 = last30.slice(0, 23);
  const prior7 = last14.slice(0, 7);
  const older = days365.slice(0, 335);

  const olderSpend = Math.max(0, max[0] - d30[0]);
  const olderLeads = Math.max(0, max[1] - d30[1]);
  const prior23Spend = Math.max(0, d30[0] - d7[0]);
  const prior23Leads = Math.max(0, d30[1] - d7[1]);
  const prior7Spend = Math.max(0, d14[0] - d7[0]);
  const prior7Leads = Math.max(0, d14[1] - d7[1]);
  const first16Spend = Math.max(0, prior23Spend - prior7Spend);
  const first16Leads = Math.max(0, prior23Leads - prior7Leads);
  const first6Spend = Math.max(0, d7[0] - yesterday[0]);
  const first6Leads = Math.max(0, d7[1] - yesterday[1]);

  const series = [
    ...splitRange(olderSpend, olderLeads, older, hash(client.slug + metaAccountId + "old")),
    ...splitRange(first16Spend, first16Leads, prior23.slice(0, 16), hash(client.slug + "p23")),
    ...splitRange(prior7Spend, prior7Leads, prior7, hash(client.slug + "p7")),
    ...splitRange(first6Spend, first6Leads, last7.slice(0, 6), hash(client.slug + "d7")),
    { date: windowEnd, spend: yesterday[0], leads: yesterday[1] },
  ];

  const campaignDefs =
    client.campaigns ??
    defaultCampaigns(client.name, d7[0], d7[1]);

  const campaignIds: string[] = [];
  for (const [ci, campaign] of campaignDefs.entries()) {
    const campaignId = `cmp_${metaAccountId}_${ci}`;
    campaignIds.push(campaignId);
    await sql(
      `insert into campaigns (id, account_id, meta_campaign_id, name, status, objective)
       values ($1,$2,$3,$4,'ACTIVE','OUTCOME_LEADS')`,
      [campaignId, accountId, `${metaAccountId}${ci + 1}`, campaign.name],
    );
    const adCount = campaign.ads;
    for (let ai = 0; ai < adCount; ai += 1) {
      const adName =
        client.slug === "marble-armour-usa" && campaign.name.includes("Utah") && ai === 0
          ? "(B) | Ad 1 | H3 | Salt | (weekly)"
          : `${campaign.name} | Ad ${ai + 1}`;
      await sql(
        `insert into ads (id, campaign_id, account_id, meta_ad_id, name, status)
         values ($1,$2,$3,$4,$5,'ACTIVE')`,
        [`ad_${metaAccountId}_${ci}_${ai}`, campaignId, accountId, `${metaAccountId}${ci}${ai}`, adName],
      );
    }
  }

  if (client.paused30 && accountId.endsWith(client.accounts[0].id)) {
    const pausedId = `cmp_${metaAccountId}_paused`;
    await sql(
      `insert into campaigns (id, account_id, meta_campaign_id, name, status, objective)
       values ($1,$2,$3,$4,'PAUSED','OUTCOME_LEADS')`,
      [pausedId, accountId, `${metaAccountId}88`, `${client.name} | Leads | Paused`],
    );
    await sql(
      `insert into ads (id, campaign_id, account_id, meta_ad_id, name, status)
       values ($1,$2,$3,$4,$5,'PAUSED')`,
      [`ad_${metaAccountId}_paused`, pausedId, accountId, `${metaAccountId}880`, `${client.name} | Paused | Ad 1`],
    );
    const pausedDays = last30.slice(0, 16);
    const pausedSeries = splitRange(client.paused30, Math.max(1, Math.round(client.paused30 / 90)), pausedDays, hash(client.slug + "paused"));
    const pausedBatch: InsightInsert[] = [];
    for (const day of pausedSeries) {
      pausedBatch.push(insightRow(day.date, "ad", `ad_${metaAccountId}_paused`, accountId, pausedId, `ad_${metaAccountId}_paused`, day.spend, day.leads, client.currency));
      pausedBatch.push(insightRow(day.date, "campaign", pausedId, accountId, pausedId, null, day.spend, day.leads, client.currency));
    }
    await insertInsights(pausedBatch);
  }

  const batch: InsightInsert[] = [];
  for (const day of series) {
    const impressions = Math.round(day.spend * (client.currency === "USD" ? 38 : 42));
    const clicks = Math.round(impressions * 0.018);
    batch.push(insightRow(day.date, "account", accountId, accountId, null, null, day.spend, day.leads, client.currency, impressions, clicks));

    const inLast7 = last7.includes(day.date);
    const inLast30 = last30.includes(day.date);
    for (const [ci, campaign] of campaignDefs.entries()) {
      const campaignId = campaignIds[ci];
      const campSpend = Math.round(day.spend * campaign.share * 100) / 100;
      const campLeads = inLast7
        ? Math.round(campaign.leads * share * (day.leads / Math.max(1, d7[1])))
        : Math.round(day.leads * campaign.share);
      batch.push(insightRow(day.date, "campaign", campaignId, accountId, campaignId, null, campSpend, campLeads, client.currency));

      if (!inLast30) continue;
      const adSpends = adSplit(campSpend, campaign.ads, client.slug === "marble-armour-usa" && campaign.name.includes("Utah"));
      const adLeads = distribute(campLeads, campaign.ads, hash(campaignId + day.date), true);
      for (let ai = 0; ai < campaign.ads; ai += 1) {
        const adId = `ad_${metaAccountId}_${ci}_${ai}`;
        batch.push(insightRow(day.date, "ad", adId, accountId, campaignId, adId, adSpends[ai], adLeads[ai], client.currency));
      }
    }
  }
  await insertInsights(batch);
}

function defaultCampaigns(name: string, spend7: number, leads7: number) {
  return [
    { name: `${name} | Leads | Core`, share: 0.46, leads: Math.round(leads7 * 0.5), ads: 4 },
    { name: `${name} | Leads | Expansion`, share: 0.33, leads: Math.round(leads7 * 0.32), ads: 3 },
    { name: `${name} | Leads | Retargeting`, share: 0.21, leads: Math.max(0, leads7 - Math.round(leads7 * 0.82)), ads: 2 },
  ].map((c) => ({ ...c, share: spend7 > 0 ? c.share : c.share }));
}

function adSplit(total: number, count: number, consolidate: boolean): number[] {
  if (count <= 1) return [total];
  if (consolidate) {
    const top = Math.round(total * 0.96 * 100) / 100;
    const rest = Math.round((total - top) * 100) / 100;
    const others = distribute(rest, count - 1, 9, false);
    return [top, ...others];
  }
  const weights = Array.from({ length: count }, (_, i) => (i === 0 ? 0.42 : i === 1 ? 0.24 : 0.34 / Math.max(1, count - 2)));
  const sum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => Math.round(((total * w) / sum) * 100) / 100);
  const drift = Math.round((total - raw.reduce((a, b) => a + b, 0)) * 100) / 100;
  raw[0] = Math.round((raw[0] + drift) * 100) / 100;
  return raw;
}

type InsightInsert = [
  string,
  string,
  string,
  string,
  string | null,
  string | null,
  number,
  number,
  number,
  number,
  number,
  number,
];

function insightRow(
  date: string,
  grain: string,
  entityId: string,
  accountId: string,
  campaignId: string | null,
  adId: string | null,
  spend: number,
  leads: number,
  currency: string,
  impressions?: number,
  clicks?: number,
): InsightInsert {
  const imps = impressions ?? Math.round(spend * (currency === "USD" ? 38 : 42));
  const clk = clicks ?? Math.round(imps * 0.018);
  const form = Math.round(leads * 0.72);
  const website = Math.max(0, leads - form);
  const messaging = leads > 0 ? Math.max(0, Math.round(leads * 0.08)) : spend > 40 ? 1 : 0;
  return [date, grain, entityId, accountId, campaignId, adId, spend, imps, clk, form, website, messaging];
}

async function insertInsights(rows: InsightInsert[]) {
  const size = 40;
  for (let i = 0; i < rows.length; i += size) {
    const chunk = rows.slice(i, i + size);
    const values: unknown[] = [];
    const placeholders = chunk.map((row, index) => {
      const offset = index * 12;
      values.push(...row);
      return `($${offset + 1},$${offset + 2},$${offset + 3},$${offset + 4},$${offset + 5},$${offset + 6},$${offset + 7},$${offset + 8},$${offset + 9},$${offset + 10},$${offset + 11},$${offset + 12})`;
    });
    await sql(
      `insert into insight_daily
        (date, grain, entity_id, account_id, campaign_id, ad_id, spend, impressions, clicks, leads_form, leads_website, messaging_starts)
       values ${placeholders.join(",")}
       on conflict (date, grain, entity_id) do update set
         spend = excluded.spend,
         impressions = excluded.impressions,
         clicks = excluded.clicks,
         leads_form = excluded.leads_form,
         leads_website = excluded.leads_website,
         messaging_starts = excluded.messaging_starts`,
      values,
    );
  }
}

async function seedMediaItems() {
  const items = [
    ["next", "Review Utah consolidation on Marble Armour USA", "Top ad has 96% of Utah spend while two other ads delivered.", "open", "marble-armour-usa", 1],
    ["next", "Kill or rebuild Classico Autocare lead ads", "Seven days of spend and no leads.", "open", "classico-autocare", 2],
    ["next", "Check Canadoor CPL against the $70 target", "Seven-day CPL is well above target.", "open", "canadoor-systems", 3],
    ["launch", "NuScape spring offer refresh", "New creative set waiting on final offer copy.", "in_progress", "nuscape", 1],
    ["launch", "Fire Monitoring Instant Form test", "Form length test queued after CPL review.", "next", "fire-monitoring", 2],
    ["decision", "Keep Mariposa paused campaigns off", "Paused campaigns still hold $5,770 of 30-day spend.", "open", "mariposa-building-services", 1],
    ["decision", "Raise or hold AZLO while stage is Pending", "CPL is under target; confirm launch budget.", "open", "azlo-laser-welders", 2],
  ] as const;
  for (const [kind, title, detail, status, slug, order] of items) {
    await sql(
      `insert into media_items (id, kind, title, detail, status, client_slug, sort_order)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [`media_${kind}_${order}`, kind, title, detail, status, slug, order],
    );
  }
}
