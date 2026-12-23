import { sql } from "./db";
import { addDays, yesterdayInZone } from "./format";
import { parseLeadActions } from "./leads";
import { EXCLUDED_META_ACCOUNT_IDS, numericAccountId } from "./names";
import { applyMetaAccounts, rematchAccounts, syncNotionLive } from "./store";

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
    const response = await fetch(next, { cache: "no-store" });
    const body = (await response.json()) as GraphPage<T> & { error?: { message?: string } };
    if (!response.ok || body.error) {
      throw new Error(body.error?.message || `Meta Graph API request failed (${response.status})`);
    }
    out.push(...(body.data ?? []));
    next = body.paging?.next;
  }
  return out;
}

export async function syncMeta(trigger: "manual" | "cron"): Promise<{
  ok: boolean;
  source: "meta";
  message: string;
  accountsSynced: number;
}> {
  if (!token()) {
    return {
      ok: false,
      source: "meta",
      message: "Meta is not connected. Add META_ACCESS_TOKEN or ingest a real Meta snapshot.",
      accountsSynced: 0,
    };
  }

  const running = await sql<{ id: string }>(
    "select id from sync_runs where status = 'running' and started_at > now() - interval '20 minutes' limit 1",
  );
  if (running.length > 0) {
    return { ok: false, source: "meta", message: "A sync is already running.", accountsSynced: 0 };
  }

  const runId = `sync_${Date.now()}`;
  await sql(`insert into sync_runs (id, status, source, message) values ($1, 'running', 'meta', $2)`, [runId, trigger]);

  try {
    const accounts = await graphGet<MetaAccount>("/me/adaccounts", {
      fields: "id,account_id,name,currency,timezone_name,account_status",
      limit: "100",
    });
    const visible = accounts.filter((account) => !EXCLUDED_META_ACCOUNT_IDS.has(numericAccountId(account.account_id || account.id)));
    await applyMetaAccounts(visible);

    let synced = 0;
    let latestWindow = yesterdayInZone("America/Toronto");
    for (const account of visible) {
      const metaId = numericAccountId(account.account_id || account.id);
      const timezone = account.timezone_name || "America/Toronto";
      const windowEnd = yesterdayInZone(timezone);
      if (windowEnd > latestWindow) latestWindow = windowEnd;
      await syncAccount(metaId, windowEnd);
      synced += 1;
    }
    await rematchAccounts();

    if (process.env.NOTION_TOKEN?.trim()) {
      try {
        await syncNotionLive();
      } catch {
        // Meta numbers can land even if Notion is unavailable.
      }
    }

    await sql(`insert into app_meta (key, value) values ('data_source', 'meta') on conflict (key) do update set value = excluded.value`);
    await sql(
      `update sync_runs set status = 'ok', finished_at = now(), source = 'meta', accounts_synced = $2,
       window_end = $3, message = $4 where id = $1`,
      [runId, synced, latestWindow, `Synced ${synced} Meta ad account${synced === 1 ? "" : "s"}.`],
    );
    return {
      ok: true,
      source: "meta",
      message: `Synced ${synced} Meta ad account${synced === 1 ? "" : "s"}.`,
      accountsSynced: synced,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed";
    await sql(`update sync_runs set status = 'error', finished_at = now(), message = $2 where id = $1`, [runId, message]);
    return { ok: false, source: "meta", message, accountsSynced: 0 };
  }
}

async function syncAccount(metaId: string, windowEnd: string) {
  const accountId = `acc_${metaId}`;
  const act = `act_${metaId}`;
  const campaigns = await graphGet<MetaCampaign>(`/${act}/campaigns`, {
    fields: "id,name,status,effective_status,objective",
    limit: "200",
  });
  const ads = await graphGet<MetaAd>(`/${act}/ads`, {
    fields: "id,name,status,effective_status,campaign_id",
    limit: "500",
  });

  await sql("delete from ads where account_id = $1", [accountId]);
  await sql("delete from campaigns where account_id = $1", [accountId]);

  for (const campaign of campaigns) {
    await sql(
      `insert into campaigns (id, account_id, meta_campaign_id, name, status, objective)
       values ($1,$2,$3,$4,$5,$6)
       on conflict (account_id, meta_campaign_id) do update set name = excluded.name, status = excluded.status, objective = excluded.objective`,
      [
        `cmp_${campaign.id}`,
        accountId,
        campaign.id,
        campaign.name || campaign.id,
        campaign.effective_status || campaign.status || "UNKNOWN",
        campaign.objective || null,
      ],
    );
  }
  for (const ad of ads) {
    if (!ad.campaign_id) continue;
    await ensureCampaign(accountId, ad.campaign_id);
    await sql(
      `insert into ads (id, campaign_id, account_id, meta_ad_id, name, status)
       values ($1,$2,$3,$4,$5,$6)
       on conflict (account_id, meta_ad_id) do update set name = excluded.name, status = excluded.status, campaign_id = excluded.campaign_id`,
      [
        `ad_${ad.id}`,
        `cmp_${ad.campaign_id}`,
        accountId,
        ad.id,
        ad.name || ad.id,
        ad.effective_status || ad.status || "UNKNOWN",
      ],
    );
  }

  const start365 = addDays(windowEnd, -364);
  const start30 = addDays(windowEnd, -29);
  await sql("delete from insight_daily where account_id = $1", [accountId]);

  const accountInsights = await graphGet<MetaInsight>(`/${act}/insights`, {
    level: "account",
    time_increment: "1",
    time_range: JSON.stringify({ since: start365, until: windowEnd }),
    fields: "spend,impressions,clicks,actions,date_start",
    limit: "500",
  });
  for (const row of accountInsights) {
    await writeInsight(row.date_start || windowEnd, "account", accountId, accountId, null, null, row);
  }

  const campaignInsights = await graphGet<MetaInsight>(`/${act}/insights`, {
    level: "campaign",
    time_increment: "1",
    time_range: JSON.stringify({ since: start365, until: windowEnd }),
    fields: "campaign_id,campaign_name,spend,impressions,clicks,actions,date_start",
    limit: "500",
  });
  for (const row of campaignInsights) {
    if (!row.campaign_id) continue;
    await ensureCampaign(accountId, row.campaign_id, row.campaign_name);
    await writeInsight(row.date_start || windowEnd, "campaign", `cmp_${row.campaign_id}`, accountId, `cmp_${row.campaign_id}`, null, row);
  }

  const adInsights = await graphGet<MetaInsight>(`/${act}/insights`, {
    level: "ad",
    time_increment: "1",
    time_range: JSON.stringify({ since: start30, until: windowEnd }),
    fields: "ad_id,ad_name,campaign_id,campaign_name,spend,impressions,clicks,actions,date_start",
    limit: "500",
  });
  for (const row of adInsights) {
    if (!row.ad_id || !row.campaign_id) continue;
    await ensureCampaign(accountId, row.campaign_id, row.campaign_name);
    await ensureAd(accountId, row.campaign_id, row.ad_id, row.ad_name);
    await writeInsight(
      row.date_start || windowEnd,
      "ad",
      `ad_${row.ad_id}`,
      accountId,
      `cmp_${row.campaign_id}`,
      `ad_${row.ad_id}`,
      row,
    );
  }
}

async function ensureCampaign(accountId: string, metaCampaignId: string, name?: string) {
  await sql(
    `insert into campaigns (id, account_id, meta_campaign_id, name, status, objective)
     values ($1,$2,$3,$4,'UNKNOWN',null)
     on conflict (account_id, meta_campaign_id) do nothing`,
    [`cmp_${metaCampaignId}`, accountId, metaCampaignId, name || metaCampaignId],
  );
}

async function ensureAd(accountId: string, metaCampaignId: string, metaAdId: string, name?: string) {
  await sql(
    `insert into ads (id, campaign_id, account_id, meta_ad_id, name, status)
     values ($1,$2,$3,$4,$5,'UNKNOWN')
     on conflict (account_id, meta_ad_id) do nothing`,
    [`ad_${metaAdId}`, `cmp_${metaCampaignId}`, accountId, metaAdId, name || metaAdId],
  );
}

async function writeInsight(
  date: string,
  grain: string,
  entityId: string,
  accountId: string,
  campaignId: string | null,
  adId: string | null,
  row: MetaInsight,
) {
  const leads = parseLeadActions(row.actions);
  await sql(
    `insert into insight_daily
      (date, grain, entity_id, account_id, campaign_id, ad_id, spend, impressions, clicks, leads_form, leads_website, messaging_starts)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     on conflict (date, grain, entity_id) do update set
       spend = excluded.spend,
       impressions = excluded.impressions,
       clicks = excluded.clicks,
       leads_form = excluded.leads_form,
       leads_website = excluded.leads_website,
       messaging_starts = excluded.messaging_starts`,
    [
      date,
      grain,
      entityId,
      accountId,
      campaignId,
      adId,
      Number(row.spend ?? 0),
      Number(row.impressions ?? 0),
      Number(row.clicks ?? 0),
      leads.leadsForm,
      leads.leadsWebsite,
      leads.messagingStarts,
    ],
  );
}
