import { insertRows, sql, transaction } from "./db";
import { addDays, yesterdayInZone } from "./format";
import { parseLeadActions } from "./leads";
import { EXCLUDED_META_ACCOUNT_IDS, numericAccountId } from "./names";
import { applyMetaAccounts, rematchAccounts } from "./store";

const GRAPH = "https://graph.facebook.com/v22.0";

type GraphPage<T> = { data?: T[]; paging?: { next?: string } };

type MetaAccount = {
  id: string;
  account_id?: string;
  name?: string;
  currency?: string;
  timezone_name?: string;
};

type MetaCampaign = {
  id: string;
  name?: string;
  status?: string;
  effective_status?: string;
  objective?: string;
};

type MetaAd = {
  id: string;
  name?: string;
  status?: string;
  effective_status?: string;
  campaign_id?: string;
};

type MetaInsight = {
  date_start?: string;
  account_id?: string;
  campaign_id?: string;
  campaign_name?: string;
  ad_id?: string;
  ad_name?: string;
  spend?: string;
  impressions?: string;
  clicks?: string;
  actions?: { action_type?: string; value?: string }[];
};

function token(): string {
  return process.env.META_ACCESS_TOKEN?.trim() ?? "";
}

async function graphGet<T>(path: string, params: Record<string, string>): Promise<T[]> {
  const access = token();
  if (!access) throw new Error("META_ACCESS_TOKEN is not configured");
  const url = new URL(path.startsWith("http") ? path : `${GRAPH}${path}`);
  if (!path.startsWith("http")) {
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    url.searchParams.set("access_token", access);
  }
  const out: T[] = [];
  let next: string | undefined = url.toString();
  let pages = 0;
  while (next && pages < 40) {
    pages += 1;
    const response = await fetch(next, { cache: "no-store", signal: AbortSignal.timeout(60_000) });
    const body = (await response.json()) as GraphPage<T> & { error?: { message?: string } };
    if (!response.ok || body.error) {
      throw new Error(body.error?.message || `Meta Graph API request failed (${response.status})`);
    }
    out.push(...(body.data ?? []));
    next = body.paging?.next;
  }
  return out;
}

const ACCOUNT_CONCURRENCY = 3;
const MINUTE_MS = 60_000;

/**
 * Accounts are saved one at a time and remember when they were last synced, so a run
 * that hits `deadline` reports "partial" and the next run picks up the ones left over.
 */
export async function syncMeta(
  trigger: "manual" | "cron",
  deadline: number,
): Promise<{ message: string; status: "ok" | "issues" | "partial" }> {
  const runId = `sync_${Date.now()}`;
  await sql(`insert into sync_runs (id, status, source, message) values ($1, 'running', 'meta', $2)`, [runId, trigger]);

  try {
    const accounts = await graphGet<MetaAccount>("/me/adaccounts", {
      fields: "id,account_id,name,currency,timezone_name,account_status",
      limit: "100",
    });
    await applyMetaAccounts(accounts);
    const visible = accounts.filter((account) => !EXCLUDED_META_ACCOUNT_IDS.has(metaIdOf(account)));

    const syncedAt = new Map(
      (await sql<{ key: string; value: string }>("select key, value from app_meta where key like 'meta_synced_%'")).map((row) => [
        row.key.slice("meta_synced_".length),
        Date.parse(row.value),
      ]),
    );
    const freshFor = trigger === "manual" ? 10 * MINUTE_MS : 18 * 60 * MINUTE_MS;
    const lastSync = (account: MetaAccount) => syncedAt.get(metaIdOf(account)) ?? 0;
    const queue = visible
      .filter((account) => Date.now() - lastSync(account) > freshFor)
      .sort((a, b) => lastSync(a) - lastSync(b));

    let latestWindow = yesterdayInZone("America/Toronto");
    let synced = visible.length - queue.length;
    const failures: string[] = [];
    await Promise.all(
      Array.from({ length: ACCOUNT_CONCURRENCY }, async () => {
        while (queue.length > 0 && Date.now() < deadline) {
          const account = queue.shift()!;
          const metaId = metaIdOf(account);
          const windowEnd = yesterdayInZone(account.timezone_name || "America/Toronto");
          try {
            await syncAccount(metaId, windowEnd);
            await sql(
              `insert into app_meta (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value`,
              [`meta_synced_${metaId}`, new Date().toISOString()],
            );
            if (windowEnd > latestWindow) latestWindow = windowEnd;
            synced += 1;
          } catch (error) {
            failures.push(`${account.name || metaId}: ${error instanceof Error ? error.message : "failed"}`);
          }
        }
      }),
    );
    await rematchAccounts();
    const { syncMetaLeads } = await import("./meta-leads");
    await syncMetaLeads().catch(() => undefined);
    if (failures.length > 0 && synced === 0) throw new Error(failures[0]);

    await sql(`insert into app_meta (key, value) values ('data_source', 'meta') on conflict (key) do update set value = excluded.value`);
    const message =
      `${synced} of ${visible.length} Meta ad accounts are up to date.` +
      (queue.length > 0 ? " The rest are still loading." : "") +
      (failures.length > 0 ? ` ${failures.length} failed. ${failures[0]}` : "");
    await sql(
      `update sync_runs set status = 'ok', finished_at = now(), accounts_synced = $2, window_end = $3, message = $4 where id = $1`,
      [runId, synced, latestWindow, message],
    );
    return { message, status: queue.length > 0 ? "partial" : failures.length > 0 ? "issues" : "ok" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed";
    await sql(`update sync_runs set status = 'error', message = $2 where id = $1`, [runId, message]);
    throw error;
  }
}

function metaIdOf(account: MetaAccount): string {
  return numericAccountId(account.account_id || account.id);
}

async function syncAccount(metaId: string, windowEnd: string) {
  const accountId = `acc_${metaId}`;
  const act = `act_${metaId}`;
  const range = (days: number) => JSON.stringify({ since: addDays(windowEnd, 1 - days), until: windowEnd });
  const insights = (level: string, fields: string, days: number) =>
    graphGet<MetaInsight>(`/${act}/insights`, {
      level,
      time_increment: "1",
      time_range: range(days),
      fields: `${fields}spend,impressions,clicks,actions,date_start`,
      limit: "500",
    });

  const campaignList = await graphGet<MetaCampaign>(`/${act}/campaigns`, {
    fields: "id,name,status,effective_status,objective",
    limit: "200",
  });
  const adList = await graphGet<MetaAd>(`/${act}/ads`, {
    fields: "id,name,status,effective_status,campaign_id",
    limit: "500",
  });
  const accountRows = await insights("account", "", 365);
  const campaignRows = await insights("campaign", "campaign_id,campaign_name,", 365);
  const adRows = await insights("ad", "ad_id,ad_name,campaign_id,campaign_name,", 30);

  const campaigns = new Map<string, Record<string, unknown>>();
  const addCampaign = (id: string, name?: string, status = "UNKNOWN", objective: string | null = null) => {
    if (campaigns.has(id)) return;
    campaigns.set(id, { id: `cmp_${id}`, account_id: accountId, meta_campaign_id: id, name: name || id, status, objective });
  };
  const ads = new Map<string, Record<string, unknown>>();
  const addAd = (id: string, campaignId: string, name?: string, status = "UNKNOWN") => {
    addCampaign(campaignId);
    if (ads.has(id)) return;
    ads.set(id, { id: `ad_${id}`, campaign_id: `cmp_${campaignId}`, account_id: accountId, meta_ad_id: id, name: name || id, status });
  };
  // Deleted campaigns and ads are missing from the lists but still have insight rows.
  for (const row of campaignList) addCampaign(row.id, row.name, row.effective_status || row.status, row.objective ?? null);
  for (const row of campaignRows) if (row.campaign_id) addCampaign(row.campaign_id, row.campaign_name);
  for (const row of adRows) if (row.campaign_id) addCampaign(row.campaign_id, row.campaign_name);
  for (const row of adList) if (row.campaign_id) addAd(row.id, row.campaign_id, row.name, row.effective_status || row.status);
  for (const row of adRows) if (row.ad_id && row.campaign_id) addAd(row.ad_id, row.campaign_id, row.ad_name);

  const rows = new Map<string, Record<string, unknown>>();
  const addInsight = (grain: string, entityId: string, row: MetaInsight, campaignId: string | null, adId: string | null) => {
    const leads = parseLeadActions(row.actions);
    const date = row.date_start || windowEnd;
    rows.set(`${date} ${grain} ${entityId}`, {
      date,
      grain,
      entity_id: entityId,
      account_id: accountId,
      campaign_id: campaignId,
      ad_id: adId,
      spend: Number(row.spend ?? 0),
      impressions: Number(row.impressions ?? 0),
      clicks: Number(row.clicks ?? 0),
      leads_form: leads.leadsForm,
      leads_website: leads.leadsWebsite,
      messaging_starts: leads.messagingStarts,
    });
  };
  for (const row of accountRows) addInsight("account", accountId, row, null, null);
  for (const row of campaignRows) if (row.campaign_id) addInsight("campaign", `cmp_${row.campaign_id}`, row, `cmp_${row.campaign_id}`, null);
  for (const row of adRows) {
    if (row.ad_id && row.campaign_id) addInsight("ad", `ad_${row.ad_id}`, row, `cmp_${row.campaign_id}`, `ad_${row.ad_id}`);
  }

  await transaction(async (query) => {
    await query("delete from insight_daily where account_id = $1", [accountId]);
    await query("delete from ads where account_id = $1", [accountId]);
    await query("delete from campaigns where account_id = $1", [accountId]);
    await insertRows(
      query,
      "campaigns",
      { id: "text", account_id: "text", meta_campaign_id: "text", name: "text", status: "text", objective: "text" },
      [...campaigns.values()],
    );
    await insertRows(
      query,
      "ads",
      { id: "text", campaign_id: "text", account_id: "text", meta_ad_id: "text", name: "text", status: "text" },
      [...ads.values()],
    );
    await insertRows(
      query,
      "insight_daily",
      {
        date: "date",
        grain: "text",
        entity_id: "text",
        account_id: "text",
        campaign_id: "text",
        ad_id: "text",
        spend: "numeric",
        impressions: "integer",
        clicks: "integer",
        leads_form: "integer",
        leads_website: "integer",
        messaging_starts: "integer",
      },
      [...rows.values()],
    );
  });
}
