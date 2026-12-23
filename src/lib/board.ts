import { getClientCashRows } from "./os-data";
import { getReportsPayload } from "./queries";
import { sql } from "./db";
import { ready } from "./queries";
import { clientHealthScore, nextAction } from "./score";
import { decodeHtmlEntities, normalizeName } from "./names";
import type { Health } from "./types";

export type BoardClient = {
  slug: string;
  name: string;
  stage: string;
  lifecycle: string;
  live: boolean;
  liveLabel: string;
  paid: number | null;
  owed: string;
  renewalDate: string | null;
  upsell: string;
  health: Health;
  score: number;
  drivers: { label: string; tone: "good" | "warn" | "bad" }[];
  nextAction: string;
  billingStatus: string | null;
  waiting: boolean;
  spend7: number;
  leads7: number;
  cpl: number | null;
  target: number | null;
  currency: string;
  cplHealth: Health;
  owedAmount: number | null;
  retainer: number | null;
};

function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const target = Date.parse(`${iso}T00:00:00Z`);
  if (!Number.isFinite(target)) return null;
  return Math.round((target - Date.now()) / 86400000);
}

export async function getClientBoard() {
  const [clients, reports] = await Promise.all([getClientCashRows(), getReportsPayload()]);
  await ready();
  const waiting = await sql<{ client_name: string | null }>(
    "select client_name from whatsapp_threads where waiting_on_us = true",
  );
  const waitingNames = new Set(waiting.map((row) => normalizeName(row.client_name ?? "")).filter(Boolean));
  const cards = [...reports.cards, ...reports.onboarding, ...reports.paused, ...reports.churned];
  const bySlug = new Map(cards.map((card) => [card.client.slug, card]));

  const rows: BoardClient[] = clients.map((client) => {
    const card = bySlug.get(client.slug);
    const live = Boolean(card && card.windows["7d"].spend > 0);
    const waitingOnUs = client.lifecycle !== "churned" && waitingNames.has(normalizeName(client.name));
    const scored = clientHealthScore({
      lifecycle: client.lifecycle,
      defcon: client.defcon,
      billingStatus: client.billingStatus,
      cplHealth: card?.health ?? "idle",
      waiting: waitingOnUs,
      responsiveness: client.responsiveness,
      adPerformance: client.adPerformance,
      spend7: card?.windows["7d"].spend ?? 0,
      hasAccount: Boolean(card),
    });
    const renewalDays = daysUntil(client.renewalDate);
    return {
      slug: client.slug,
      name: client.name,
      stage: client.stage,
      lifecycle: client.lifecycle,
      live,
      liveLabel: live ? "Live now" : card ? "Not live" : "No ad account",
      paid: client.paid,
      owed: client.owedLabel,
      renewalDate: client.renewalDate,
      upsell: client.upsell,
      health: scored.tone,
      score: scored.score,
      drivers: scored.drivers,
      nextAction: nextAction({
        lifecycle: client.lifecycle,
        billingStatus: client.billingStatus,
        defcon: client.defcon,
        waiting: waitingOnUs,
        renewalDays,
        cplHealth: card?.health ?? "idle",
        live,
      }),
      billingStatus: client.billingStatus,
      waiting: waitingOnUs,
      spend7: card?.windows["7d"].spend ?? 0,
      leads7: card?.windows["7d"].leads ?? 0,
      cpl: card?.windows["7d"].cpl ?? null,
      target: card?.client.cplTargetHigh ?? null,
      currency: card?.currency ?? "CAD",
      cplHealth: card?.health ?? "idle",
      owedAmount: client.owed,
      retainer: client.retainer,
    };
  });

  const stageOrder = ["Kick Off", "First Term", "Renewed", "Paused", "Churned"];
  const groups = stageOrder.map((stage) => ({
    stage,
    clients: rows.filter((row) => row.stage === stage),
  }));
  const other = rows.filter((row) => !stageOrder.includes(row.stage));
  if (other.length) groups.push({ stage: "Other", clients: other });

  return {
    tiles: {
      active: rows.filter((row) => row.lifecycle === "active").length,
      live: rows.filter((row) => row.live).length,
      notLive: rows.filter((row) => row.lifecycle === "active" && !row.live).length,
      billingDue: rows.filter((row) => row.billingStatus === "Due" || row.billingStatus === "Late" || row.billingStatus === "Failed").length,
      renewals: rows.filter((row) => {
        const days = daysUntil(row.renewalDate);
        return days != null && days >= 0 && days <= 60 && row.lifecycle !== "churned";
      }).length,
    },
    groups,
    rows,
  };
}

export async function getLeadBoard() {
  const reports = await getReportsPayload();
  await ready();
  const stages = await sql<{ client_slug: string | null; client_name: string | null; stage: string | null }>(
    "select client_slug, client_name, stage from tracker_lead_stages",
  );
  const highlevel = await sql<{ n: string }>("select count(*)::text as n from calendar_events where source = 'highlevel'");
  const highlevelHealth = await sql<{ status: string; message: string | null }>(
    "select status, message from source_health where source = 'highlevel'",
  );
  const leadNote = await sql<{ value: string }>("select value from app_meta where key = 'meta_leads_message'").catch(() => []);
  const recentLeads = await sql<{
    id: string;
    created_time: string | Date;
    client_name: string | null;
    campaign_name: string | null;
    ad_name: string | null;
    form_name: string | null;
  }>(
    `select l.id, l.created_time, c.name as client_name, l.campaign_name, l.ad_name, l.form_name
     from meta_leads l
     left join clients c on c.id = l.client_id
     order by l.created_time desc
     limit 40`,
  ).catch(() => []);
  const wanted = ["New", "Attempted", "Answered", "Booked", "Pending", "Won", "Lost"];
  const cards = [...reports.cards, ...reports.onboarding, ...reports.paused, ...reports.churned];
  const rows = cards.map((card) => {
    const mine = stages.filter(
      (row) => row.client_slug === card.client.slug || normalizeName(row.client_name ?? "") === normalizeName(card.client.name),
    );
    const funnel = Object.fromEntries(wanted.map((stage) => [stage, mine.filter((row) => (row.stage ?? "").toLowerCase() === stage.toLowerCase()).length]));
    return {
      slug: card.client.slug,
      name: card.client.name,
      lifecycle: card.client.lifecycle,
      currency: card.currency,
      spend7: card.windows["7d"].spend,
      leads7: card.windows["7d"].leads,
      leads30: card.windows["30d"].leads,
      form30: card.windows["30d"].leadsForm,
      website30: card.windows["30d"].leadsWebsite,
      form7: card.windows["7d"].leadsForm,
      website7: card.windows["7d"].leadsWebsite,
      cpl7: card.windows["7d"].cpl,
      target: card.client.cplTargetHigh,
      health: card.health,
      trackerCount: mine.length,
      funnel,
    };
  });
  return {
    active: rows.filter((row) => row.lifecycle === "active" || row.lifecycle === "onboarding"),
    inactive: rows.filter((row) => row.lifecycle === "paused" || row.lifecycle === "churned"),
    trackerLoaded: stages.length > 0,
    highlevelCount: Number(highlevel[0]?.n ?? 0),
    highlevelMessage: highlevelHealth[0]?.message ?? null,
    leadMessage: leadNote[0]?.value ?? null,
    recentLeads: recentLeads.map((lead) => ({
      id: lead.id,
      createdTime: new Date(lead.created_time).toISOString(),
      clientName: lead.client_name,
      campaignName: lead.campaign_name,
      adName: lead.ad_name,
      formName: lead.form_name,
    })),
  };
}

export async function getTrendBoard() {
  const reports = await getReportsPayload();
  const cards = reports.cards;
  const currencies = [...new Set(cards.map((card) => card.currency))].sort();
  await ready();
  const blocks = [];
  for (const currency of currencies) {
    const group = cards.filter((card) => card.currency === currency);
    const accountIds = group.flatMap((card) => card.accounts.map((account) => account.id));
    const windowEnd = group.map((card) => card.windowEnd).sort().at(-1) ?? "";
    const campaigns = accountIds.length
      ? await sql<{ id: string; account_id: string; name: string }>(
          "select id, account_id, name from campaigns where account_id = any($1::text[])",
          [accountIds],
        )
      : [];
    const cgfByAccount = new Map<string, Set<string>>();
    for (const campaign of campaigns) {
      if (!/\bCGF\b/i.test(campaign.name)) continue;
      const set = cgfByAccount.get(campaign.account_id) ?? new Set<string>();
      set.add(campaign.id);
      cgfByAccount.set(campaign.account_id, set);
    }
    const accountDays = accountIds.length
      ? await sql<{ date: string | Date; spend: string | number; leads_form: string | number; leads_website: string | number; account_id: string; campaign_id: string | null }>(
          `select date, spend, leads_form, leads_website, account_id, campaign_id from insight_daily
           where grain = 'account' and account_id = any($1::text[])
           order by date`,
          [accountIds],
        )
      : [];
    const campaignDays = accountIds.length
      ? await sql<{ date: string | Date; spend: string | number; leads_form: string | number; leads_website: string | number; account_id: string; campaign_id: string | null }>(
          `select date, spend, leads_form, leads_website, account_id, campaign_id from insight_daily
           where grain = 'campaign' and account_id = any($1::text[])
           order by date`,
          [accountIds],
        )
      : [];
    const launchByAccount = new Map<string, string | null>();
    for (const card of group) {
      for (const account of card.accounts) launchByAccount.set(account.id, card.client.launchDate);
    }
    const days = [
      ...accountDays.filter((row) => !cgfByAccount.has(row.account_id)),
      ...campaignDays.filter((row) => {
        const ids = cgfByAccount.get(row.account_id);
        return Boolean(ids && row.campaign_id && ids.has(row.campaign_id));
      }),
    ];
    const usable = days.filter((row) => {
      const date = String(row.date).slice(0, 10);
      if (cgfByAccount.has(row.account_id)) return true;
      const launch = launchByAccount.get(row.account_id);
      return !launch || launch < "2010-01-01" || date >= launch;
    });
    blocks.push({
      currency,
      windowEnd,
      months: bucket(usable, "month"),
      weeks: bucket(usable, "week"),
      clients: group.map((card) => {
        const ids = new Set(card.accounts.map((account) => account.id));
        const mine = usable.filter((row) => ids.has(row.account_id));
        return {
          slug: card.client.slug,
          name: card.client.name,
          spend7: card.windows["7d"].spend,
          leads7: card.windows["7d"].leads,
          cpl7: card.windows["7d"].cpl,
          health: card.health,
          weeks: spark(mine),
        };
      }),
    });
  }
  return { blocks, cards };
}

function bucket(
  rows: { date: string | Date; spend: string | number; leads_form: string | number; leads_website: string | number }[],
  grain: "month" | "week",
) {
  const map = new Map<string, { spend: number; leads: number }>();
  for (const row of rows) {
    const date = String(row.date).slice(0, 10);
    const key = grain === "month" ? date.slice(0, 7) : weekStart(date);
    const current = map.get(key) ?? { spend: 0, leads: 0 };
    current.spend += Number(row.spend ?? 0);
    current.leads += Number(row.leads_form ?? 0) + Number(row.leads_website ?? 0);
    map.set(key, current);
  }
  const keys = [...map.keys()].sort();
  return keys.map((key, index) => {
    const current = map.get(key)!;
    const prior = index > 0 ? map.get(keys[index - 1])! : null;
    const cpl = current.leads > 0 ? current.spend / current.leads : null;
    const priorCpl = prior && prior.leads > 0 ? prior.spend / prior.leads : null;
    return {
      key,
      spend: current.spend,
      leads: current.leads,
      cpl,
      priorSpend: prior?.spend ?? null,
      priorLeads: prior?.leads ?? null,
      priorCpl,
    };
  });
}

function spark(
  rows: { date: string | Date; spend: string | number; leads_form: string | number; leads_website: string | number }[],
): { key: string; spend: number; leads: number }[] {
  const weeks = bucket(rows, "week");
  return weeks.slice(-8).map((week) => ({ key: week.key, spend: week.spend, leads: week.leads }));
}

function weekStart(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - weekday + 1);
  return date.toISOString().slice(0, 10);
}

export async function getClientQuick(slug: string) {
  const board = await getClientBoard();
  const client = board.rows.find((row) => row.slug === slug);
  if (!client) return null;
  await ready();
  const reports = await getReportsPayload();
  const card = [...reports.cards, ...reports.onboarding, ...reports.paused, ...reports.churned].find((row) => row.client.slug === slug);
  const tasks = await sql<{ id: string; title: string; status: string | null }>(
    "select id, title, status from notion_tasks where client_name ilike $1 order by title limit 8",
    [client.name],
  );
  const whatsapp = await sql<{ last_message: string | null; waiting_on_us: boolean }>(
    "select last_message, waiting_on_us from whatsapp_threads where client_name ilike $1 limit 1",
    [client.name],
  );
  const meetings = await sql<{ id: string; title: string | null; started_at: string | Date | null; summary: string | null }>(
    "select id, title, started_at, summary from fathom_meetings where client_name ilike $1 order by started_at desc nulls last limit 4",
    [client.name],
  );
  const thread = whatsapp[0];
  const waiting = Boolean(thread?.waiting_on_us) && client.lifecycle !== "churned";
  return {
    client,
    currency: card?.currency ?? "CAD",
    windows: card
      ? (["30d", "14d", "7d"] as const).map((key) => ({
          label: card.windows[key].label,
          spend: card.windows[key].spend,
          leads: card.windows[key].leads,
          cpl: card.windows[key].cpl,
        }))
      : [],
    health: card?.health ?? "idle",
    tasks,
    whatsapp: thread
      ? { lastMessage: thread.last_message ? decodeHtmlEntities(thread.last_message) : null, waiting }
      : null,
    meetings: meetings.map((meeting) => ({
      id: meeting.id,
      title: meeting.title,
      startedAt: meeting.started_at ? new Date(meeting.started_at).toISOString() : null,
      summary: meeting.summary,
    })),
    brief: [
      `${client.name} is ${client.lifecycle}.`,
      client.live ? "Ads spent in the last 7 complete days." : "No ad spend in the last 7 complete days.",
      `Paid ${client.paid == null ? "not recorded" : `$${client.paid.toLocaleString("en-US")}`}. Owed: ${client.owed}.`,
      client.renewalDate ? `Renewal ${client.renewalDate}.` : "No renewal date recorded.",
      waiting ? "WhatsApp is waiting on a reply." : "WhatsApp is not waiting on us.",
      meetings[0]?.title ? `Last call: ${meetings[0].title}.` : "No Fathom call matched to this client.",
    ],
  };
}
