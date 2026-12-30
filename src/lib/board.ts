import { getClientCashRows } from "./os-data";
import { getReportsPayload } from "./queries";
import { sql } from "./db";
import { ready } from "./queries";
import { clientHealthScore, nextAction } from "./score";
import { buildTerm, deskGroup, type TermPlan } from "./term";
import { sourceConnected } from "./sources";
import { decodeHtmlEntities, matchStripeClient, normalizeName } from "./names";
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
  contractLabel: string | null;
  term: TermPlan;
  deskGroup: string;
  dealType: string;
  lastPaid: string | null;
  billingStatusLabel: string;
  whatsapp: { text: string; sender: string; side: string; at: string | null; waiting: boolean } | null;
  whatsappNote: string;
  openTasks: number;
  nextTask: string | null;
  openTickets: number;
  latestMeeting: string | null;
  payments: { id: string; amount: number; currency: string; paidAt: string | null }[];
  paidNote: string;
  adsLaunchedLabel: string;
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
  const activity = await loadActivity();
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
      contractLabel: client.contractLabel,
      term: buildTerm({
        contract: client.contractLabel,
        launchDate: client.launchDate,
        endDate: client.endDate,
        firstSpend: activity.firstSpend.get(client.slug) ?? null,
      }),
      deskGroup: "Program",
      dealType: "Deal type is not recorded",
      lastPaid: activity.payments.get(client.slug)?.[0]?.paidAt ?? client.billingDate,
      payments: activity.payments.get(client.slug) ?? [],
      paidNote: paidNote(client.paid, activity.stripeTotals.get(client.slug) ?? 0),
      adsLaunchedLabel: "Not yet",
      billingStatusLabel: client.billingStatus ?? "Billing status is not recorded",
      whatsapp: activity.whatsapp.get(normalizeName(client.name)) ?? null,
      whatsappNote: activity.whatsappNote,
      openTasks: activity.tasks.get(normalizeName(client.name))?.count ?? 0,
      nextTask: activity.tasks.get(normalizeName(client.name))?.next ?? null,
      openTickets: activity.tickets.get(client.slug) ?? 0,
      latestMeeting: activity.meetings.get(normalizeName(client.name)) ?? null,
    };
  });

  for (const row of rows) {
    const client = clients.find((item) => item.slug === row.slug)!;
    const stripeTotal = activity.stripeTotals.get(row.slug) ?? 0;
    row.paid = combinedPaid(client.paid, stripeTotal);
    row.adsLaunchedLabel = row.term.adsLaunched ?? (row.live ? "Live now" : "Not yet");
    row.deskGroup = deskGroup({
      lifecycle: client.lifecycle,
      paid: row.paid,
      billingStatus: client.billingStatus,
      retainer: client.retainer,
      renewalDate: client.renewalDate,
      term: row.term,
    });
  }

  const stageOrder = ["Onboarding", "Program", "System Management", "Pending", "On hold", "Closed"];
  const groups = stageOrder.map((stage) => ({
    stage,
    clients: rows.filter((row) => row.deskGroup === stage),
  }));

  return {
    tiles: {
      every: rows.length,
      live: rows.filter((row) => row.live).length,
      notLive: rows.filter((row) => !row.live && row.lifecycle !== "churned").length,
      pending: rows.filter((row) => row.deskGroup === "Pending").length,
      endingSoon: rows.filter((row) => row.term.daysLeft != null && row.term.daysLeft >= 0 && row.term.daysLeft <= 14 && row.lifecycle !== "churned").length,
      billingDue: rows.filter((row) => row.billingStatus === "Due" || row.billingStatus === "Late" || row.billingStatus === "Failed").length,
      healthWatch: rows.filter((row) => row.health !== "good" && row.lifecycle !== "churned").length,
      whatsappWaiting: rows.filter((row) => row.waiting).length,
      openTasks: activity.openTasks,
    },
    groups,
    rows,
  };
}

async function loadActivity() {
  await ensureWhatsAppMessages();
  const firstSpendRows = await sql<{ slug: string; first_spend: string | Date }>(
    `select c.slug, min(i.date)::text as first_spend
     from clients c
     join ad_accounts a on a.client_id = c.id
     join insight_daily i on i.account_id = a.id and i.spend > 0
     left join campaigns camp on camp.id = i.campaign_id
     where c.source = 'notion'
       and (
         (
           exists (select 1 from campaigns named where named.account_id = a.id and named.name ilike '%CGF%')
           and i.grain = 'campaign'
           and camp.name ilike '%CGF%'
         )
         or (
           not exists (select 1 from campaigns named where named.account_id = a.id and named.name ilike '%CGF%')
           and i.grain = 'account'
         )
       )
     group by c.slug`,
  );
  const threads = await sql<{ client_name: string | null; last_message: string | null; last_message_at: string | Date | null; waiting_on_us: boolean }>(
    "select client_name, last_message, last_message_at, waiting_on_us from whatsapp_threads",
  ).catch(() => []);
  const latestMessages = await sql<{ client_name: string | null; sender: string | null; side: string; sent_at: string | Date | null; body: string | null }>(
    `select distinct on (client_name) client_name, sender, side, sent_at, body
     from whatsapp_messages
     order by client_name, sent_at desc nulls last`,
  ).catch(() => []);
  const taskRows = await sql<{ client_name: string | null; title: string; status: string | null; due_date: string | Date | null }>(
    "select client_name, title, status, due_date from notion_tasks",
  ).catch(() => []);
  const ticketRows = await sql<{ client_slug: string | null; status: string }>(
    "select client_slug, status from app_tickets",
  ).catch(() => []);
  const meetingRows = await sql<{ client_name: string | null; title: string | null; started_at: string | Date | null }>(
    "select client_name, title, started_at from fathom_meetings order by started_at desc nulls last",
  ).catch(() => []);
  const paymentRows = await sql<{ id: string; client_slug: string | null; client_name: string | null; amount: string | number | null; currency: string | null; paid_at: string | Date | null }>(
    "select id, client_slug, client_name, amount, currency, paid_at from stripe_client_payments where status = 'paid' order by paid_at desc nulls last",
  ).catch(() => []);
  const notionClients = await sql<{ slug: string; name: string }>("select slug, name from clients where source = 'notion'").catch(() => []);
  const notionNames = notionClients.map((client) => client.name);
  for (const payment of paymentRows) {
    if (payment.client_slug) continue;
    const matched = matchStripeClient({ names: [payment.client_name] }, notionNames);
    const client = notionClients.find((row) => row.name === matched);
    if (client) payment.client_slug = client.slug;
  }
  const health = await sql<{ source: string; message: string | null }>(
    "select source, message from source_health where source in ('whatsapp', 'notion', 'fathom')",
  ).catch(() => []);

  const open = (status: string | null) => !/done|complete|closed|cancelled/i.test(status ?? "");
  const tasks = new Map<string, { count: number; next: string | null }>();
  for (const task of taskRows.filter((row) => open(row.status))) {
    const key = normalizeName(task.client_name ?? "");
    if (!key) continue;
    const current = tasks.get(key) ?? { count: 0, next: null };
    current.count += 1;
    const due = isoDay(task.due_date);
    if (!current.next) current.next = due ? `${task.title} · due ${due}` : task.title;
    tasks.set(key, current);
  }
  const whatsapp = new Map<string, { text: string; sender: string; side: string; at: string | null; waiting: boolean }>();
  for (const message of latestMessages) {
    const key = normalizeName(message.client_name ?? "");
    if (!key || !message.body) continue;
    const thread = threads.find((row) => normalizeName(row.client_name ?? "") === key);
    whatsapp.set(key, {
      text: decodeHtmlEntities(message.body),
      sender: message.sender || (message.side === "cgf" ? "CGF" : "Client"),
      side: message.side,
      at: message.sent_at ? new Date(message.sent_at).toISOString() : null,
      waiting: Boolean(thread?.waiting_on_us),
    });
  }
  for (const thread of threads) {
    const key = normalizeName(thread.client_name ?? "");
    if (!key || whatsapp.has(key) || !thread.last_message) continue;
    whatsapp.set(key, {
      text: decodeHtmlEntities(thread.last_message),
      sender: "Latest message",
      side: thread.waiting_on_us ? "client" : "cgf",
      at: thread.last_message_at ? new Date(thread.last_message_at).toISOString() : null,
      waiting: thread.waiting_on_us,
    });
  }
  const meetings = new Map<string, string>();
  for (const meeting of meetingRows) {
    const key = normalizeName(meeting.client_name ?? "");
    if (!key || meetings.has(key)) continue;
    const when = meeting.started_at ? new Date(meeting.started_at).toISOString().slice(0, 10) : "date not recorded";
    meetings.set(key, `${meeting.title ?? "Meeting"} · ${when}`);
  }
  const tickets = new Map<string, number>();
  for (const ticket of ticketRows.filter((row) => row.status === "open" && row.client_slug)) {
    tickets.set(ticket.client_slug!, (tickets.get(ticket.client_slug!) ?? 0) + 1);
  }
  const whatsappHealth = health.find((row) => row.source === "whatsapp")?.message;
  return {
    firstSpend: new Map(firstSpendRows.map((row) => [row.slug, isoDay(row.first_spend)]).filter((entry): entry is [string, string] => Boolean(entry[1]))),
    stripeTotals: stripeTotalsFrom(paymentRows),
    payments: paymentsBySlug(paymentRows),
    whatsapp,
    whatsappNote: sourceConnected("whatsapp")
      ? whatsappHealth ?? "WhatsApp conversation history has not been stored yet."
      : "WhatsApp is not connected.",
    tasks,
    tickets,
    meetings,
    openTasks: taskRows.filter((row) => open(row.status)).length,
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
      const date = isoDay(row.date);
      if (!date) return false;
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
    const date = isoDay(row.date);
    if (!date) continue;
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
  const tasks = await sql<{ id: string; title: string; status: string | null; assignee: string | null; due_date: string | Date | null }>(
    "select id, title, status, assignee, due_date from notion_tasks where client_name ilike $1 order by due_date nulls last, title limit 12",
    [client.name],
  );
  await ensureWhatsAppMessages();
  const threadRows = await sql<{ client_name: string | null; last_message: string | null; waiting_on_us: boolean }>(
    "select client_name, last_message, waiting_on_us from whatsapp_threads",
  );
  const whatsapp = threadRows.filter((row) => normalizeName(row.client_name ?? "") === normalizeName(client.name)).slice(0, 1);
  const conversationRows = await sql<{ id: string; sender: string | null; side: string; sent_at: string | Date | null; body: string | null; client_name: string | null; thread_client: string | null }>(
    `select m.id, m.sender, m.side, m.sent_at, m.body, m.client_name, t.client_name as thread_client
     from whatsapp_messages m
     left join whatsapp_threads t on t.id = m.thread_id
     order by m.sent_at desc nulls last`,
  );
  const conversation = conversationRows
    .filter((message) => clientNameMatches(message.client_name, client.name) || clientNameMatches(message.thread_client, client.name))
    .slice(0, 15);
  const tickets = await sql<{ id: string; title: string; detail: string | null; status: string }>(
    "select id, title, detail, status from app_tickets where client_slug = $1 order by created_at desc",
    [slug],
  );
  const flow = await sql<{ id: string; title: string; status: string | null; priority: string | null }>(
    "select id, title, status, priority from content_flow where client_name ilike $1 order by title limit 12",
    [client.name],
  );
  const notes = await sql<{ id: string; body: string; created_at: string | Date }>(
    "select id, body, created_at from app_notes where client_slug = $1 order by created_at desc",
    [slug],
  );
  const hub = await sql<{ trade: string | null; offer: string | null; service_area: string | null; checkin_notes: string | null; notion_url: string | null }>(
    "select trade, offer, service_area, checkin_notes, notion_url from clients where slug = $1",
    [slug],
  );
  const healthRows = await sql<{ source: string; status: string; message: string | null }>(
    "select source, status, message from source_health where source in ('whatsapp', 'notion', 'fathom', 'highlevel')",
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
    tasks: tasks.map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      assignee: task.assignee && !task.assignee.includes("user://") ? task.assignee : null,
      dueDate: isoDay(task.due_date),
    })),
    whatsapp: thread
      ? { lastMessage: thread.last_message ? decodeHtmlEntities(thread.last_message) : null, waiting }
      : null,
    conversation: conversation.map((message) => ({
      id: message.id,
      sender: message.sender || (message.side === "cgf" ? "CGF" : "Client"),
      side: message.side,
      sentAt: message.sent_at ? new Date(message.sent_at).toISOString() : null,
      body: message.body ? decodeHtmlEntities(message.body) : "",
    })),
    tickets,
    flow,
    notes: notes.map((note) => ({ id: note.id, body: note.body, createdAt: new Date(note.created_at).toISOString() })),
    hub: hub[0] ?? null,
    sourceNotes: {
      whatsapp: sourceConnected("whatsapp") ? healthRows.find((row) => row.source === "whatsapp")?.message ?? null : "WhatsApp is not connected.",
      notion: sourceConnected("notion") ? healthRows.find((row) => row.source === "notion")?.message ?? null : "Notion is not connected.",
      fathom: sourceConnected("fathom") ? healthRows.find((row) => row.source === "fathom")?.message ?? null : "Fathom is not connected.",
      highlevel: sourceConnected("highlevel") ? healthRows.find((row) => row.source === "highlevel")?.message ?? null : "HighLevel is not connected.",
    },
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

function isoDay(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  return null;
}

function clientNameMatches(stored: string | null | undefined, clientName: string): boolean {
  const left = normalizeName(stored ?? "");
  const right = normalizeName(clientName);
  if (!left || !right) return false;
  if (left === right) return true;
  const shorter = left.length <= right.length ? left : right;
  const longer = left.length <= right.length ? right : left;
  return shorter.length >= 6 && (longer === shorter || longer.startsWith(`${shorter} `) || longer.endsWith(` ${shorter}`) || longer.includes(` ${shorter} `));
}

function combinedPaid(notion: number | null, stripe: number): number | null {
  if ((notion == null || notion === 0) && stripe > 0) return stripe;
  if (notion != null && notion > 0 && stripe > 0) return Math.max(notion, stripe);
  if (notion != null) return notion;
  return stripe > 0 ? stripe : null;
}

function paidNote(notion: number | null, stripe: number): string {
  if (stripe > 0 && (notion == null || notion === 0)) {
    return "Paid is the matched Stripe total. Notion cash collected is 0 or not recorded.";
  }
  if (stripe > 0 && notion != null && notion > 0 && Math.abs(stripe - notion) < 0.01) {
    return "Notion cash collected and matched Stripe payments are the same amount, so they are shown once.";
  }
  if (stripe > 0 && notion != null && notion > 0) {
    return "Paid uses the larger of Notion cash collected and matched Stripe payments, so the same money is not counted twice.";
  }
  if (notion != null) return "Paid is the Notion cash collected. No matched Stripe payment is stored for this client.";
  return "Paid is not recorded.";
}

function stripeTotalsFrom(
  rows: { client_slug: string | null; amount: string | number | null; currency: string | null }[],
): Map<string, number> {
  const bySlug = new Map<string, { cad: number; other: number; currencies: Set<string> }>();
  for (const row of rows) {
    if (!row.client_slug) continue;
    const current = bySlug.get(row.client_slug) ?? { cad: 0, other: 0, currencies: new Set<string>() };
    const currency = (row.currency ?? "CAD").toUpperCase();
    const amount = Number(row.amount ?? 0);
    current.currencies.add(currency);
    if (currency === "CAD") current.cad += amount;
    else current.other += amount;
    bySlug.set(row.client_slug, current);
  }
  return new Map(
    [...bySlug].map(([slug, total]) => [slug, total.cad > 0 || total.currencies.has("CAD") ? total.cad : total.other]),
  );
}

function paymentsBySlug(
  rows: { id: string; client_slug: string | null; amount: string | number | null; currency: string | null; paid_at: string | Date | null }[],
): Map<string, { id: string; amount: number; currency: string; paidAt: string | null }[]> {
  const map = new Map<string, { id: string; amount: number; currency: string; paidAt: string | null }[]>();
  for (const row of rows) {
    if (!row.client_slug) continue;
    const list = map.get(row.client_slug) ?? [];
    list.push({
      id: row.id,
      amount: Number(row.amount ?? 0),
      currency: (row.currency ?? "CAD").toUpperCase(),
      paidAt: isoDay(row.paid_at) ?? (row.paid_at ? new Date(row.paid_at).toISOString().slice(0, 10) : null),
    });
    map.set(row.client_slug, list);
  }
  return map;
}

async function ensureWhatsAppMessages(): Promise<void> {
  await sql(`create table if not exists whatsapp_messages (
    id text primary key,
    thread_id text not null,
    client_name text,
    sender text,
    side text not null,
    sent_at timestamptz,
    body text
  )`);
  await sql("create index if not exists whatsapp_messages_thread_idx on whatsapp_messages (thread_id, sent_at desc)");
}
