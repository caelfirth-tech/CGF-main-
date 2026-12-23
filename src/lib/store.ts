import { readFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "./db";
import { lifecycleFromHub } from "./lifecycle";
import {
  EXCLUDED_META_ACCOUNT_IDS,
  HIDDEN_META_ACCOUNT_IDS,
  KNOWN_BLANK_MAPPINGS,
  SECONDARY_ACCOUNTS,
  extractAccountIds,
  normalizeName,
  numericAccountId,
  slugify,
  stripHtml,
} from "./names";
import { checkinFromUnknown, fetchLiveNotion, hubFromUnknown, type CheckinRecord, type HubRecord } from "./notion";

export type MetaAccountSnapshot = {
  id?: string;
  account_id?: string;
  name?: string;
  currency?: string;
  timezone_name?: string;
  timezone?: string;
  account_status?: number | string;
};

type ClientMatchRow = {
  id: string;
  slug: string;
  name: string;
  notion_page_id: string | null;
  source: string;
};

function isoDate(value: string | Date | null | undefined): string | null {
  if (value == null || value === "") return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return null;
}

function asRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload.filter((row) => row && typeof row === "object") as Record<string, unknown>[];
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    for (const key of ["results", "rows", "data", "accounts", "clients", "checkins"]) {
      if (Array.isArray(record[key])) return asRows(record[key]);
    }
  }
  return [];
}

async function uniqueSlug(base: string, existingId?: string): Promise<string> {
  let slug = slugify(base);
  let n = 2;
  while (true) {
    const found = await sql<{ id: string }>("select id from clients where slug = $1", [slug]);
    if (!found[0] || found[0].id === existingId) return slug;
    slug = `${slugify(base).slice(0, 50)}-${n}`;
    n += 1;
  }
}

export async function wipeSampleData(): Promise<void> {
  const source = await sql<{ value: string }>("select value from app_meta where key = 'data_source'");
  if (source[0]?.value !== "sample") return;
  await sql("delete from insight_daily");
  await sql("delete from ads");
  await sql("delete from campaigns");
  await sql("delete from ad_accounts");
  await sql("delete from notion_checkins");
  await sql("delete from clients");
  await sql("delete from media_items");
  await sql("delete from sync_runs");
  await sql("delete from app_meta where key in ('data_source', 'sample_version')");
}

export async function applyHubRecords(records: HubRecord[]): Promise<number> {
  let count = 0;
  for (const record of records) {
    const lifecycle = lifecycleFromHub(record.stage, record.status);
    const existing = record.pageId
      ? await sql<{ id: string; slug: string }>("select id, slug from clients where notion_page_id = $1", [record.pageId])
      : await sql<{ id: string; slug: string }>("select id, slug from clients where lower(name) = lower($1) and source = 'notion'", [
          record.name,
        ]);
    const id = existing[0]?.id ?? `cli_${record.pageId ?? slugify(record.name)}`;
    const slug = existing[0]?.slug ?? (await uniqueSlug(record.name, id));
    await sql(
      `insert into clients (
         id, slug, name, stage, lifecycle, hub_status, notion_page_id, notion_url, client_code,
         defcon, trade, offer, service_area, ad_spend_day, ad_performance, cash_collected, billing_status,
         stat_sheet_url, launch_date, end_date, churn_reason, contract_label, csm_name, drive_url, source,
         renewal_date, retainer, upsell_amount, upgraded, responsiveness, billing_date
       ) values (
         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,'notion',
         $25,$26,$27,$28,$29,$30
       )
       on conflict (id) do update set
         name = excluded.name,
         stage = excluded.stage,
         lifecycle = excluded.lifecycle,
         hub_status = excluded.hub_status,
         notion_page_id = excluded.notion_page_id,
         notion_url = excluded.notion_url,
         client_code = excluded.client_code,
         defcon = excluded.defcon,
         trade = excluded.trade,
         offer = excluded.offer,
         service_area = excluded.service_area,
         ad_spend_day = excluded.ad_spend_day,
         ad_performance = excluded.ad_performance,
         cash_collected = excluded.cash_collected,
         billing_status = excluded.billing_status,
         stat_sheet_url = excluded.stat_sheet_url,
         launch_date = excluded.launch_date,
         end_date = excluded.end_date,
         churn_reason = excluded.churn_reason,
         contract_label = excluded.contract_label,
         csm_name = excluded.csm_name,
         drive_url = excluded.drive_url,
         renewal_date = excluded.renewal_date,
         retainer = excluded.retainer,
         upsell_amount = excluded.upsell_amount,
         upgraded = excluded.upgraded,
         responsiveness = excluded.responsiveness,
         billing_date = excluded.billing_date,
         source = 'notion'`,
      [
        id,
        slug,
        record.name,
        record.stage ?? record.status ?? "Kick Off",
        lifecycle,
        record.status,
        record.pageId,
        record.url,
        record.clientCode,
        record.defcon,
        record.trade,
        record.offer,
        record.serviceArea,
        record.adSpendDay,
        record.adPerformance,
        record.cashCollected,
        record.billingStatus,
        record.statSheetUrl,
        record.launchDate,
        record.endDate,
        record.churnReason,
        record.contractLabel,
        record.csmName,
        record.driveUrl,
        record.renewalDate,
        record.retainer,
        record.upsellAmount,
        record.upgraded,
        record.responsiveness,
        record.billingDate,
      ],
    );
    count += 1;
  }
  return count;
}

export async function applyCheckinRecords(records: CheckinRecord[]): Promise<number> {
  const clients = await sql<{ id: string; name: string; notion_page_id: string | null }>(
    "select id, name, notion_page_id from clients where source = 'notion'",
  );
  const byPage = new Map(clients.filter((row) => row.notion_page_id).map((row) => [row.notion_page_id as string, row]));
  const byName = new Map(clients.map((row) => [normalizeName(row.name), row]));
  let count = 0;
  for (const record of records) {
    const client =
      record.hubPageIds.map((id) => byPage.get(id)).find(Boolean) ?? byName.get(normalizeName(record.clientName)) ?? null;
    const id = record.pageId ?? `chk_${slugify(record.clientName)}`;
    await sql(
      `insert into notion_checkins (
         id, notion_url, client_id, client_name, status, notes, solution, action_status,
         last_checkin, creative_refresh, meta_tracker_url, ad_spend_day, updated_at
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, now())
       on conflict (id) do update set
         notion_url = excluded.notion_url,
         client_id = excluded.client_id,
         client_name = excluded.client_name,
         status = excluded.status,
         notes = excluded.notes,
         solution = excluded.solution,
         action_status = excluded.action_status,
         last_checkin = excluded.last_checkin,
         creative_refresh = excluded.creative_refresh,
         meta_tracker_url = excluded.meta_tracker_url,
         ad_spend_day = excluded.ad_spend_day,
         updated_at = now()`,
      [
        id,
        record.url,
        client?.id ?? null,
        record.clientName,
        record.status,
        record.notes,
        record.solution,
        record.actionStatus,
        isoDate(record.lastCheckin),
        record.creativeRefresh,
        record.metaTrackerUrl,
        record.adSpendDay,
      ],
    );
    count += 1;
  }

  const latest = await sql<{
    client_id: string;
    notes: string | null;
    status: string | null;
    action_status: string | null;
    solution: string | null;
    last_checkin: string | Date | null;
    creative_refresh: string | null;
    meta_tracker_url: string | null;
    ad_spend_day: string | null;
  }>(
    `select distinct on (client_id) client_id, notes, status, action_status, solution, last_checkin,
            creative_refresh, meta_tracker_url, ad_spend_day
     from notion_checkins
     where client_id is not null
     order by client_id, last_checkin desc nulls last, updated_at desc`,
  );
  for (const row of latest) {
    await sql(
      `update clients set
         checkin_notes = $2,
         checkin_status = $3,
         checkin_action = $4,
         checkin_solution = $5,
         checkin_at = $6,
         creative_refresh = $7,
         meta_tracker_url = coalesce($8, meta_tracker_url),
         ad_spend_day = coalesce(ad_spend_day, $9)
       where id = $1`,
      [
        row.client_id,
        row.notes,
        row.status,
        row.action_status,
        row.solution,
        isoDate(row.last_checkin),
        row.creative_refresh,
        row.meta_tracker_url,
        row.ad_spend_day && !row.ad_spend_day.startsWith("rollupResult:") ? row.ad_spend_day : null,
      ],
    );
  }
  return count;
}

export async function applyMetaAccounts(accounts: MetaAccountSnapshot[]): Promise<number> {
  let count = 0;
  for (const account of accounts) {
    const metaId = numericAccountId(account.account_id || account.id || "");
    if (!metaId || EXCLUDED_META_ACCOUNT_IDS.has(metaId)) continue;
    const name = stripHtml(account.name?.trim() || `Ad account ${metaId}`);
    const timezone = account.timezone_name || account.timezone || "America/Toronto";
    const existing = await sql<{ id: string }>("select id from ad_accounts where meta_account_id = $1", [metaId]);
    if (existing[0]) {
      await sql(`update ad_accounts set name = $2, currency = $3, timezone = $4 where meta_account_id = $1`, [
        metaId,
        name,
        account.currency || "CAD",
        timezone,
      ]);
    } else {
      await sql(
        `insert into ad_accounts (id, client_id, meta_account_id, name, currency, timezone, shown_as, hidden)
         values ($1,null,$2,$3,$4,$5,'auto',false)`,
        [`acc_${metaId}`, metaId, name, account.currency || "CAD", timezone],
      );
    }
    count += 1;
  }
  const own = accounts.find((account) => numericAccountId(account.account_id || account.id || "") === "1384183329435078");
  if (own) {
    const metaId = "1384183329435078";
    const existing = await sql<{ id: string }>("select id from ad_accounts where meta_account_id = $1", [metaId]);
    if (existing[0]) {
      await sql(`update ad_accounts set name = $2, hidden = true, shown_as = 'hidden' where meta_account_id = $1`, [
        metaId,
        own.name?.trim() || "CGF MEDIA CORPORATION",
      ]);
    } else {
      await sql(
        `insert into ad_accounts (id, client_id, meta_account_id, name, currency, timezone, shown_as, hidden)
         values ($1,null,$2,$3,$4,$5,'hidden',true)`,
        [`acc_${metaId}`, metaId, own.name?.trim() || "CGF MEDIA CORPORATION", own.currency || "CAD", own.timezone_name || own.timezone || "America/Toronto"],
      );
    }
  }
  await rematchAccounts();
  return count;
}

export async function rematchAccounts(): Promise<{ matched: number; unmatched: number }> {
  const clients = await sql<ClientMatchRow & { meta_hint?: string }>(
    "select id, slug, name, notion_page_id, source from clients",
  );
  const hub = await sql<{
    id: string;
    name: string;
    notion_page_id: string | null;
  }>("select id, name, notion_page_id from clients where source = 'notion'");
  const hints = await sql<{ id: string; value: string }>("select key as id, value from app_meta where key like 'hub_meta_%'");
  const hintByClient = new Map(hints.map((row) => [row.id.replace(/^hub_meta_/, ""), row.value]));

  const accounts = await sql<{
    id: string;
    client_id: string | null;
    meta_account_id: string;
    name: string;
    shown_as: string;
  }>("select id, client_id, meta_account_id, name, shown_as from ad_accounts");

  const claimed = new Map<string, string>();
  for (const client of hub) {
    const key = normalizeName(client.name);
    const ids = [
      ...extractAccountIds(hintByClient.get(client.id) ?? ""),
      ...(KNOWN_BLANK_MAPPINGS[key] ?? []),
      ...(SECONDARY_ACCOUNTS[key] ?? []),
    ];
    for (const metaId of ids) {
      if (!HIDDEN_META_ACCOUNT_IDS.has(metaId) && !claimed.has(metaId)) claimed.set(metaId, client.id);
    }
  }
  for (const client of hub) {
    const key = normalizeName(client.name);
    for (const account of accounts) {
      if (claimed.has(account.meta_account_id) || HIDDEN_META_ACCOUNT_IDS.has(account.meta_account_id)) continue;
      const accountName = normalizeName(account.name);
      if (accountName === key || accountName.includes(key) || key.includes(accountName)) {
        claimed.set(account.meta_account_id, client.id);
      }
    }
  }

  let matched = 0;
  let unmatched = 0;
  for (const account of accounts) {
    if (HIDDEN_META_ACCOUNT_IDS.has(account.meta_account_id)) {
      await sql("update ad_accounts set client_id = null, hidden = true, shown_as = 'hidden' where id = $1", [account.id]);
      continue;
    }
    if (account.shown_as === "manual" && account.client_id) {
      matched += 1;
      continue;
    }
    const clientId = claimed.get(account.meta_account_id) ?? null;
    if (clientId) {
      await sql("update ad_accounts set client_id = $2 where id = $1", [account.id, clientId]);
      matched += 1;
      continue;
    }
    const unmatchedId = `cli_unmatched_${account.meta_account_id}`;
    const unmatchedSlug = await uniqueSlug(account.name, unmatchedId);
    await sql(
      `insert into clients (id, slug, name, stage, lifecycle, source)
       values ($1,$2,$3,'Unmatched','unmatched','meta')
       on conflict (id) do update set name = excluded.name, lifecycle = 'unmatched', source = 'meta'`,
      [unmatchedId, unmatchedSlug, stripHtml(account.name)],
    );
    await sql("update ad_accounts set client_id = $2 where id = $1", [account.id, unmatchedId]);
    unmatched += 1;
  }

  await sql(
    `delete from clients
     where source = 'meta'
       and id not in (select client_id from ad_accounts where client_id is not null)`,
  );
  void clients;
  return { matched, unmatched };
}

export async function rememberHubMetaHints(records: HubRecord[]): Promise<void> {
  const clients = await sql<{ id: string; notion_page_id: string | null; name: string }>(
    "select id, notion_page_id, name from clients where source = 'notion'",
  );
  for (const record of records) {
    const client =
      clients.find((row) => row.notion_page_id && row.notion_page_id === record.pageId) ??
      clients.find((row) => normalizeName(row.name) === normalizeName(record.name));
    if (!client) continue;
    await sql(
      `insert into app_meta (key, value) values ($1,$2)
       on conflict (key) do update set value = excluded.value`,
      [`hub_meta_${client.id}`, record.metaAdAccount ?? ""],
    );
  }
}

export async function ingestPayload(payload: {
  notionClientHub?: unknown;
  notionAdCheckins?: unknown;
  metaAccounts?: unknown;
}): Promise<{ hub: number; checkins: number; accounts: number; matched: number; unmatched: number }> {
  await wipeSampleData();
  const hub = asRows(payload.notionClientHub).map(hubFromUnknown).filter((row): row is HubRecord => row != null);
  const checkins = asRows(payload.notionAdCheckins)
    .map(checkinFromUnknown)
    .filter((row): row is CheckinRecord => row != null);
  const accounts = asRows(payload.metaAccounts) as MetaAccountSnapshot[];
  const hubCount = hub.length ? await applyHubRecords(hub) : 0;
  if (hub.length) await rememberHubMetaHints(hub);
  const checkinCount = checkins.length ? await applyCheckinRecords(checkins) : 0;
  const accountCount = accounts.length ? await applyMetaAccounts(accounts) : 0;
  if (!accounts.length) await rematchAccounts();
  const match = await rematchAccounts();
  await sql(
    `insert into app_meta (key, value) values ('data_source', 'ingest')
     on conflict (key) do update set value = excluded.value`,
  );
  return { hub: hubCount, checkins: checkinCount, accounts: accountCount, ...match };
}

async function readSnapshot(names: string[]): Promise<unknown | null> {
  const dirs = [
    process.env.SNAPSHOT_DIR?.trim(),
    path.join(process.cwd(), ".snapshots"),
    path.join(process.cwd(), "bootstrap"),
  ].filter(Boolean) as string[];
  for (const dir of dirs) {
    for (const name of names) {
      try {
        return JSON.parse(await readFile(path.join(dir, name), "utf8")) as unknown;
      } catch {
        // Snapshot files are optional and must never be committed.
      }
    }
  }
  return null;
}

export async function seedFromLocalSnapshots(): Promise<boolean> {
  const [hub, checkins, accounts] = await Promise.all([
    readSnapshot(["notion_client_hub.json", "hub.json"]),
    readSnapshot(["notion_ad_checkin_tracker.json", "checkins.json"]),
    readSnapshot(["meta_ad_accounts.json", "accounts.json"]),
  ]);
  if (!hub && !checkins && !accounts) return false;
  await ingestPayload({
    notionClientHub: hub ?? [],
    notionAdCheckins: checkins ?? [],
    metaAccounts: accounts ?? [],
  });
  await sql(
    `insert into app_meta (key, value) values ('data_source', 'snapshot')
     on conflict (key) do update set value = excluded.value`,
  );
  return true;
}

export async function syncNotionLive(): Promise<{ ok: boolean; message: string; hub: number; checkins: number; checkinsReadable: boolean }> {
  if (!process.env.NOTION_TOKEN?.trim()) {
    return { ok: false, message: "NOTION_TOKEN is not configured", hub: 0, checkins: 0, checkinsReadable: false };
  }
  const live = await fetchLiveNotion();
  await wipeSampleData();
  const hub = await applyHubRecords(live.hub);
  await rememberHubMetaHints(live.hub);
  const checkins = live.checkins.length ? await applyCheckinRecords(live.checkins) : 0;
  await rematchAccounts();
  await sql(
    `insert into app_meta (key, value) values ('notion_source', 'live')
     on conflict (key) do update set value = excluded.value`,
  );
  const checkinNote = live.checkinError
    ? ` Ad Check-in Tracker was not readable: ${live.checkinError}`
    : "";
  return {
    ok: true,
    message: `Synced ${hub} Client HUB rows and ${checkins} ad check-ins.${checkinNote}`,
    hub,
    checkins,
    checkinsReadable: !live.checkinError,
  };
}

export async function accountStats(): Promise<{ accountCount: number; matchedCount: number }> {
  const accounts = await sql<{ n: string }>(
    "select count(*)::text as n from ad_accounts where hidden = false and meta_account_id <> '1384183329435078'",
  );
  const matched = await sql<{ n: string }>(
    `select count(*)::text as n from ad_accounts a
     join clients c on c.id = a.client_id
     where a.hidden = false and a.meta_account_id <> '1384183329435078' and c.source = 'notion'`,
  );
  return { accountCount: Number(accounts[0]?.n ?? 0), matchedCount: Number(matched[0]?.n ?? 0) };
}
