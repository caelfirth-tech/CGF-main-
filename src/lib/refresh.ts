import { fathomError, highlevelError, readApiBody, slackError, stripeError } from "./api-read";
import { insertRows, sql, transaction } from "./db";
import { decodeHtmlEntities, matchClientLabel, matchClientName, matchStripeClient } from "./names";
import { latestScheduledSlot } from "./schedule";
import { listSourceStates, type SourceId } from "./sources";
import { syncNotionLive } from "./store";
import { syncMeta } from "./meta-sync";

export const TASKS_DATABASE_ID = "2e6dc466-5772-8114-9bce-e34e9693e80d";
export const CONTENT_FLOW_DATABASE_ID = "2e6dc466-5772-813c-90fa-d0de1622a044";

const FETCH_TIMEOUT_MS = 45_000;
/** The route may run for 300 seconds. Meta stops starting new accounts at this point and the next run continues. */
const SOFT_DEADLINE_MS = 220_000;
const LEASE_MS = 310_000;
const LEASE_KEY = "refresh_lease";

type JobResult = { message: string; status?: "ok" | "issues" | "partial" };

function timeout(): AbortSignal {
  return AbortSignal.timeout(FETCH_TIMEOUT_MS);
}

async function eachLimit<T>(items: T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(limit, queue.length) }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
    }),
  );
}

async function replaceRows(
  table: string,
  columns: Record<string, string>,
  rows: Record<string, unknown>[],
  where = "true",
): Promise<void> {
  const unique = [...new Map(rows.map((row) => [row.id, row])).values()];
  await transaction(async (query) => {
    await query(`delete from ${table} where ${where}`);
    await insertRows(query, table, columns, unique);
  });
}

async function mark(source: SourceId, status: string, message: string) {
  await sql(
    `insert into source_health (source, connected, status, message, last_success_at, updated_at)
     values ($1, true, $2, $3, case when $2 in ('ok','issues','partial') then now() else null end, now())
     on conflict (source) do update set
       connected = true,
       status = excluded.status,
       message = excluded.message,
       last_success_at = coalesce(excluded.last_success_at, source_health.last_success_at),
       updated_at = now()`,
    [source, status, message],
  );
}

async function notionQuery(databaseId: string): Promise<Record<string, unknown>[]> {
  const token = process.env.NOTION_TOKEN?.trim() ?? "";
  const rows: Record<string, unknown>[] = [];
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
      signal: timeout(),
    });
    const body = (await response.json()) as {
      results?: Record<string, unknown>[];
      has_more?: boolean;
      next_cursor?: string | null;
      message?: string;
    };
    if (!response.ok) throw new Error(body.message || `Notion query failed (${response.status})`);
    rows.push(...(body.results ?? []));
    cursor = body.has_more ? body.next_cursor ?? undefined : undefined;
  } while (cursor);
  return rows;
}

function notionTitle(page: Record<string, unknown>, keys: string[]): string {
  const properties = (page.properties ?? {}) as Record<string, { title?: { plain_text?: string }[]; rich_text?: { plain_text?: string }[]; select?: { name?: string }; status?: { name?: string }; date?: { start?: string }; multi_select?: { name?: string }[]; people?: { name?: string }[] }>;
  for (const key of keys) {
    const prop = properties[key];
    const title = prop?.title?.map((item) => item.plain_text ?? "").join("").trim();
    if (title) return title;
  }
  return "Untitled";
}

function notionSelect(page: Record<string, unknown>, key: string): string | null {
  const properties = (page.properties ?? {}) as Record<string, { select?: { name?: string }; status?: { name?: string }; multi_select?: { name?: string }[]; people?: { name?: string }[]; date?: { start?: string } }>;
  const prop = properties[key];
  return prop?.status?.name ?? prop?.select?.name ?? prop?.multi_select?.map((item) => item.name).filter(Boolean).join(", ") ?? prop?.people?.map((item) => item.name).filter(Boolean).join(", ") ?? prop?.date?.start ?? null;
}

async function refreshNotion(): Promise<JobResult> {
  const hub = await syncNotionLive();
  const tasks = await notionQuery(TASKS_DATABASE_ID);
  await replaceRows(
    "notion_tasks",
    { id: "text", title: "text", status: "text", client_name: "text", assignee: "text", due_date: "date", url: "text" },
    tasks.map((page) => ({
      id: String(page.id),
      title: notionTitle(page, ["Name"]),
      status: notionSelect(page, "Status"),
      client_name: notionSelect(page, "Client"),
      assignee: notionSelect(page, "Assigned To"),
      due_date: isoDate(notionSelect(page, "Due Date")),
      url: typeof page.url === "string" ? page.url : null,
    })),
  );
  const flow = await notionQuery(CONTENT_FLOW_DATABASE_ID);
  await replaceRows(
    "content_flow",
    { id: "text", title: "text", status: "text", client_name: "text", priority: "text", url: "text" },
    flow.map((page) => ({
      id: String(page.id),
      title: notionTitle(page, ["Video Name", "Name"]),
      status: notionSelect(page, "Status"),
      client_name: notionSelect(page, "Client"),
      priority: notionSelect(page, "Priority"),
      url: typeof page.url === "string" ? page.url : null,
    })),
  );
  return { message: hub.message, status: hub.checkinsReadable ? "ok" : "issues" };
}

function isoDate(value: string | null): string | null {
  if (!value) return null;
  return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

async function clientNames(): Promise<string[]> {
  const rows = await sql<{ name: string }>("select name from clients where source = 'notion'");
  return rows.map((row) => row.name);
}

async function refreshFathom(): Promise<JobResult> {
  const key = process.env.FATHOM_API_KEY?.trim() ?? "";
  const clients = await clientNames();
  const meetings: Record<string, unknown>[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 8; page += 1) {
    const url = new URL("https://api.fathom.ai/external/v1/meetings");
    url.searchParams.set("include_summary", "true");
    if (cursor) url.searchParams.set("cursor", cursor);
    const response = await fetch(url, {
      headers: { "X-Api-Key": key },
      cache: "no-store",
      signal: timeout(),
    });
    const parsed = await readApiBody(response);
    const body = (parsed.json ?? {}) as {
      items?: Record<string, unknown>[];
      meetings?: Record<string, unknown>[];
      next_cursor?: string | null;
      message?: string;
    };
    if (!response.ok) throw new Error(fathomError(response.status, parsed.json, parsed.text));
    meetings.push(...(body.items ?? body.meetings ?? []));
    cursor = body.next_cursor ?? undefined;
    if (!cursor) break;
  }
  await replaceRows(
    "fathom_meetings",
    { id: "text", title: "text", client_name: "text", started_at: "timestamptz", summary: "text", url: "text" },
    meetings.map((meeting) => {
      const title = String(meeting.title ?? meeting.meeting_title ?? "Meeting");
      const summary = meeting.default_summary as { markdown_formatted?: unknown } | string | null | undefined;
      const markdown = summary && typeof summary === "object" ? summary.markdown_formatted : null;
      const startedAt = [meeting.recording_start_time, meeting.created_at].find((value) => typeof value === "string");
      const url = [meeting.url, meeting.share_url].find((value) => typeof value === "string");
      return {
        id: String(meeting.recording_id ?? meeting.id ?? crypto.randomUUID()),
        title,
        client_name: matchClientName(title, clients),
        started_at: startedAt ?? null,
        summary: typeof meeting.summary === "string" ? meeting.summary : typeof markdown === "string" ? markdown : null,
        url: url ?? null,
      };
    }),
  );
  return { message: `${meetings.length} recent calls loaded.` };
}

function clientGroupName(name: string): string | null {
  const trimmed = name.trim();
  if (!/^CGF\s*\|/i.test(trimmed)) return null;
  if (/\b(test|core team|internal team)\b/i.test(trimmed)) return null;
  return trimmed.replace(/^CGF\s*\|\s*/i, "").replace(/\s+-\s+(Meta Ads|Onboarding|Meta ads)$/i, "").trim() || trimmed;
}

async function twoChat(path: string): Promise<Record<string, unknown>> {
  const key = process.env.TWOCHAT_API_KEY?.trim() ?? "";
  const response = await fetch(`https://api.p.2chat.io${path}`, {
    headers: { "X-User-API-Key": key },
    cache: "no-store",
      signal: timeout(),
  });
  const body = (await response.json()) as Record<string, unknown> & { message?: string; error_message?: string };
  if (!response.ok || body.success === false) {
    throw new Error(body.message || body.error_message || `2Chat request failed (${response.status})`);
  }
  return body;
}

type WhatsAppMessage = { id: string; text: string | null; at: string | null; viaApi: boolean; sender: string; pushname: string };

function whatsAppMessage(raw: Record<string, unknown>, index: number): WhatsAppMessage {
  const payload = (raw.message ?? {}) as { text?: unknown; media?: { type?: unknown } };
  const participant = (raw.participant ?? {}) as { phone_number?: unknown; pushname?: unknown };
  const at = typeof raw.created_at === "string" ? raw.created_at : null;
  const media = payload && typeof payload === "object" ? (payload as { media?: { type?: unknown } }).media : null;
  const text = typeof payload.text === "string" && payload.text.trim()
    ? decodeHtmlEntities(payload.text).slice(0, 500)
    : typeof media?.type === "string"
      ? media.type
      : null;
  return {
    id: String(raw.uuid ?? raw.id ?? `${at ?? "message"}-${index}`),
    text,
    at,
    viaApi: raw.sent_by === "api",
    sender: String(participant.phone_number ?? raw.remote_phone_number ?? "").replace(/\D/g, ""),
    pushname: String(participant.pushname ?? ""),
  };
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

/** Someone who writes in this many different client groups works for CGF. A client is only ever in their own. */
const STAFF_GROUP_COUNT = 3;

async function refreshWhatsApp(): Promise<JobResult> {
  await ensureWhatsAppMessages();
  const clients = await clientNames();
  const numbersBody = await twoChat("/open/whatsapp/get-numbers?status=connected&page_number=0&results_per_page=50");
  const numbers = Array.isArray(numbersBody.numbers) ? (numbersBody.numbers as Record<string, unknown>[]) : [];
  const phones = numbers.map((row) => String(row.phone_number ?? "")).filter(Boolean);
  const staff = new Set(["17052414362", ...phones.map((phone) => phone.replace(/\D/g, ""))]);

  const groups = new Map<string, { name: string; label: string; messages: WhatsAppMessage[] }>();
  for (const phone of phones) {
    const body = await twoChat(`/open/whatsapp/groups/${encodeURIComponent(phone)}`);
    for (const group of Array.isArray(body.data) ? (body.data as Record<string, unknown>[]) : []) {
      const name = String(group.wa_group_name ?? group.name ?? "");
      const label = clientGroupName(name);
      const uuid = String(group.uuid ?? "");
      if (label && uuid) groups.set(uuid, { name, label, messages: [] });
    }
  }

  let unreadable = 0;
  await eachLimit([...groups], 5, async ([uuid, group]) => {
    try {
      const body = await twoChat(`/open/whatsapp/groups/messages/${encodeURIComponent(uuid)}?page_number=0`);
      const messages = Array.isArray(body.messages) ? (body.messages as Record<string, unknown>[]) : [];
      group.messages = messages.map((message, index) => whatsAppMessage(message, index)).sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
    } catch {
      unreadable += 1;
    }
  });

  const groupsBySender = new Map<string, Set<string>>();
  for (const [uuid, group] of groups) {
    for (const message of group.messages) {
      if (!message.sender) continue;
      groupsBySender.set(message.sender, (groupsBySender.get(message.sender) ?? new Set()).add(uuid));
    }
  }
  for (const [sender, seen] of groupsBySender) if (seen.size >= STAFF_GROUP_COUNT) staff.add(sender);

  const lifecycleByName = new Map(
    (await sql<{ name: string; lifecycle: string }>("select name, lifecycle from clients where source = 'notion'")).map((row) => [
      row.name,
      row.lifecycle,
    ]),
  );
  await replaceRows(
    "whatsapp_threads",
    { id: "text", name: "text", client_name: "text", last_message: "text", last_message_at: "timestamptz", waiting_on_us: "boolean" },
    [...groups].map(([uuid, group]) => {
      const latest = group.messages.find((message) => !message.viaApi) ?? group.messages[0];
      const clientName = matchClientLabel(group.label, clients) ?? group.label;
      const churned = lifecycleByName.get(clientName) === "churned";
      return {
        id: uuid,
        name: group.name,
        client_name: clientName,
        last_message: latest?.text ?? null,
        last_message_at: latest?.at ?? null,
        waiting_on_us:
          !churned &&
          Boolean(latest && !latest.viaApi && !staff.has(latest.sender) && !/cgf|cael firth/i.test(latest.pushname)),
      };
    }),
  );
  const storedMessages = [...groups].flatMap(([uuid, group]) => {
    const clientName = matchClientLabel(group.label, clients) ?? group.label;
    return group.messages.slice(0, 15).map((message) => {
      const cgf = message.viaApi || staff.has(message.sender) || /cgf|cael firth/i.test(message.pushname);
      return {
        id: `${uuid}:${message.id}`,
        thread_id: uuid,
        client_name: clientName,
        sender: message.pushname || (cgf ? "CGF" : "Client"),
        side: cgf ? "cgf" : "client",
        sent_at: message.at,
        body: message.text,
      };
    });
  });
  await replaceRows(
    "whatsapp_messages",
    { id: "text", thread_id: "text", client_name: "text", sender: "text", side: "text", sent_at: "timestamptz", body: "text" },
    storedMessages,
  );
  return {
    message: `${groups.size} client groups loaded. ${storedMessages.length} recent messages stored.${unreadable ? ` Messages could not be read in ${unreadable}.` : ""}`,
    status: unreadable ? "issues" : "ok",
  };
}

async function refreshSlack(): Promise<JobResult> {
  const key = process.env.SLACK_BOT_TOKEN?.trim() ?? "";
  const response = await fetch("https://slack.com/api/conversations.history?channel=C0CFBKJJ030&limit=20", {
    headers: { Authorization: `Bearer ${key}` },
    cache: "no-store",
      signal: timeout(),
  });
  const parsed = await readApiBody(response);
  const body = (parsed.json ?? {}) as { ok?: boolean; messages?: Record<string, unknown>[]; error?: string };
  if (!response.ok || !body.ok) throw new Error(slackError(response.status, parsed.json, parsed.text));
  const messages = body.messages ?? [];
  await replaceRows(
    "slack_posts",
    { id: "text", channel: "text", author: "text", text: "text", posted_at: "timestamptz" },
    messages.map((message) => ({
      id: String(message.ts ?? crypto.randomUUID()),
      channel: "6-daily-standup",
      author: typeof message.user === "string" ? message.user : null,
      text: typeof message.text === "string" ? message.text : null,
      posted_at: new Date(Number(message.ts ?? 0) * 1000).toISOString(),
    })),
  );
  return { message: `${messages.length} standup posts loaded.` };
}

type StripeCharge = {
  id?: string;
  amount?: number;
  amount_captured?: number;
  amount_refunded?: number;
  paid?: boolean;
  created?: number;
  currency?: string;
  description?: string | null;
  customer?: string | { id?: string; name?: string | null; email?: string | null } | null;
  billing_details?: { name?: string | null; email?: string | null };
  receipt_email?: string | null;
};

type StripeInvoice = {
  id?: string;
  status?: string | null;
  amount_paid?: number;
  currency?: string;
  customer?: string | { id?: string; name?: string | null; email?: string | null } | null;
  customer_name?: string | null;
  customer_email?: string | null;
  created?: number;
  status_transitions?: { paid_at?: number | null };
};

type StoredPayment = {
  id: string;
  client_name: string | null;
  client_slug: string | null;
  amount: number;
  currency: string;
  paid_at: string;
  status: string;
  customer_id: string | null;
  paid_unix: number;
};

async function stripeCharges(expandCustomer: boolean): Promise<StripeCharge[]> {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  const charges: StripeCharge[] = [];
  let startingAfter: string | undefined;
  for (let page = 0; page < 5; page += 1) {
    const url = new URL("https://api.stripe.com/v1/charges");
    url.searchParams.set("limit", "100");
    if (expandCustomer) url.searchParams.append("expand[]", "data.customer");
    if (startingAfter) url.searchParams.set("starting_after", startingAfter);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: timeout(),
    });
    // A restricted key may read charges but not customers.
    if (response.status === 403 && expandCustomer) return stripeCharges(false);
    const parsed = await readApiBody(response);
    const body = (parsed.json ?? {}) as { data?: StripeCharge[]; has_more?: boolean; error?: { message?: string } };
    if (!response.ok) throw new Error(stripeError(response.status, parsed.json, parsed.text, key));
    const rows = body.data ?? [];
    charges.push(...rows);
    startingAfter = rows.at(-1)?.id;
    if (!body.has_more || !startingAfter) break;
  }
  return charges;
}

async function stripeInvoices(): Promise<StripeInvoice[]> {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  const invoices: StripeInvoice[] = [];
  let startingAfter: string | undefined;
  for (let page = 0; page < 5; page += 1) {
    const url = new URL("https://api.stripe.com/v1/invoices");
    url.searchParams.set("limit", "100");
    url.searchParams.set("status", "paid");
    if (startingAfter) url.searchParams.set("starting_after", startingAfter);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: timeout(),
    });
    const parsed = await readApiBody(response);
    const body = (parsed.json ?? {}) as { data?: StripeInvoice[]; has_more?: boolean };
    if (!response.ok) throw new Error(stripeError(response.status, parsed.json, parsed.text, key));
    const rows = body.data ?? [];
    invoices.push(...rows);
    startingAfter = rows.at(-1)?.id;
    if (!body.has_more || !startingAfter) break;
  }
  return invoices;
}

function stripeCustomerId(customer: StripeCharge["customer"] | StripeInvoice["customer"]): string | null {
  if (!customer) return null;
  if (typeof customer === "string") return customer;
  return customer.id ?? null;
}

function invoiceCoveredByCharge(invoice: StoredPayment, charges: StoredPayment[]): boolean {
  return charges.some((charge) => {
    const sameCustomer = Boolean(invoice.customer_id && charge.customer_id && invoice.customer_id === charge.customer_id);
    const sameClient = Boolean(invoice.client_slug && charge.client_slug && invoice.client_slug === charge.client_slug);
    if (!sameCustomer && !sameClient) return false;
    if (charge.currency !== invoice.currency) return false;
    if (Math.abs(charge.amount - invoice.amount) > 0.009) return false;
    return Math.abs(charge.paid_unix - invoice.paid_unix) <= 3 * 86400;
  });
}

async function refreshStripe(): Promise<JobResult> {
  const names = await clientNames();
  const slugs = new Map(
    (await sql<{ name: string; slug: string }>("select name, slug from clients where source = 'notion'")).map((row) => [row.name, row.slug]),
  );
  const charges = (await stripeCharges(true)).flatMap((charge) => {
    const amount = (Number(charge.amount_captured ?? charge.amount ?? 0) - Number(charge.amount_refunded ?? 0)) / 100;
    if (!charge.paid || amount <= 0) return [];
    const customer = charge.customer && typeof charge.customer === "object" ? charge.customer : null;
    const matched = matchStripeClient(
      {
        names: [customer?.name, charge.billing_details?.name, charge.description],
        emails: [customer?.email, charge.billing_details?.email, charge.receipt_email],
      },
      names,
    );
    const label = customer?.name || charge.billing_details?.name || customer?.email || charge.receipt_email || null;
    return [
      {
        id: charge.id ?? crypto.randomUUID(),
        client_name: matched ?? label,
        client_slug: matched ? slugs.get(matched) ?? null : null,
        amount,
        currency: (charge.currency ?? "cad").toUpperCase(),
        paid_at: new Date((charge.created ?? 0) * 1000).toISOString(),
        status: "paid",
        customer_id: stripeCustomerId(charge.customer),
        paid_unix: charge.created ?? 0,
      },
    ];
  });
  let invoiceRows: StripeInvoice[] = [];
  let invoiceNote = "";
  try {
    invoiceRows = await stripeInvoices();
  } catch (error) {
    invoiceNote = error instanceof Error ? ` Paid invoices could not be read: ${error.message}` : " Paid invoices could not be read.";
  }
  const invoices = invoiceRows.flatMap((invoice) => {
    const amount = Number(invoice.amount_paid ?? 0) / 100;
    if (invoice.status !== "paid" || amount <= 0) return [];
    const customer = invoice.customer && typeof invoice.customer === "object" ? invoice.customer : null;
    const matched = matchStripeClient(
      {
        names: [invoice.customer_name, customer?.name],
        emails: [invoice.customer_email, customer?.email],
      },
      names,
    );
    const paidUnix = invoice.status_transitions?.paid_at ?? invoice.created ?? 0;
    return [
      {
        id: invoice.id ?? crypto.randomUUID(),
        client_name: matched ?? invoice.customer_name ?? customer?.name ?? null,
        client_slug: matched ? slugs.get(matched) ?? null : null,
        amount,
        currency: (invoice.currency ?? "cad").toUpperCase(),
        paid_at: new Date(paidUnix * 1000).toISOString(),
        status: "paid",
        customer_id: stripeCustomerId(invoice.customer),
        paid_unix: paidUnix,
      },
    ];
  });
  const payments = [...charges, ...invoices.filter((invoice) => !invoiceCoveredByCharge(invoice, charges))];
  await replaceRows(
    "stripe_client_payments",
    { id: "text", client_name: "text", client_slug: "text", amount: "numeric", currency: "text", paid_at: "timestamptz", status: "text" },
    payments.map((payment) => ({
      id: payment.id,
      client_name: payment.client_name,
      client_slug: payment.client_slug,
      amount: payment.amount,
      currency: payment.currency,
      paid_at: payment.paid_at,
      status: payment.status,
    })),
  );
  const totals: Record<string, number> = {};
  for (const payment of payments) totals[payment.currency] = (totals[payment.currency] ?? 0) + payment.amount;
  await sql(
    `insert into executive_finance (key, value, source, updated_at)
     values ('stripe_recent_charges', $1::jsonb, 'stripe', now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [JSON.stringify({ count: payments.length, totals })],
  );
  return { message: `Recent payments loaded.${invoiceNote}`, status: invoiceNote ? "issues" : "ok" };
}

async function highlevelCall(path: string): Promise<{ ok: boolean; status: number; body: Record<string, unknown>; text: string }> {
  const key = process.env.HIGHLEVEL_API_KEY?.trim() ?? "";
  const response = await fetch(`https://services.leadconnectorhq.com${path}`, {
    headers: { Authorization: `Bearer ${key}`, Version: "2021-07-28", Accept: "application/json" },
    cache: "no-store",
    signal: timeout(),
  });
  const parsed = await readApiBody(response);
  return { ok: response.ok, status: response.status, body: parsed.json ?? {}, text: parsed.text };
}

async function highlevel(path: string): Promise<Record<string, unknown>> {
  const result = await highlevelCall(path);
  if (!result.ok) throw new Error(highlevelError(result.status, result.body, result.text));
  return result.body;
}

/** Location-scoped private tokens cannot call /locations/search. Read the location that token can open. */
const CGF_MEDIA_LOCATION_ID = "gBlrzcrK7EKqScfdG5AJ";

function locationIdFromToken(token: string): string | null {
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { locationId?: unknown; location_id?: unknown };
    const id = payload.locationId ?? payload.location_id;
    return typeof id === "string" && id.trim() ? id.trim() : null;
  } catch {
    return null;
  }
}

async function readOwnLocation(): Promise<{ id: string; name: string } | null> {
  const token = process.env.HIGHLEVEL_API_KEY?.trim() ?? "";
  const candidates = [locationIdFromToken(token), CGF_MEDIA_LOCATION_ID].filter((id): id is string => Boolean(id));
  for (const id of [...new Set(candidates)]) {
    const result = await highlevelCall(`/locations/${encodeURIComponent(id)}`);
    if (!result.ok) continue;
    const location = (result.body.location ?? result.body) as Record<string, unknown>;
    const name = String(location.name ?? "");
    const locationId = String(location.id ?? id);
    if (locationId && name) return { id: locationId, name };
  }
  return null;
}

async function refreshHighLevel(): Promise<JobResult> {
  const clients = await clientNames();
  const locations: { id: string; name: string }[] = [];
  const search = await highlevelCall("/locations/search?limit=100&skip=0");
  if (!search.ok && (search.status === 403 || /forbidden/i.test(String(search.body.message ?? "")))) {
    const own = await readOwnLocation();
    if (!own) {
      throw new Error(
        `HighLevel refused the location list (HTTP ${search.status}). This key cannot list client locations, and its own location could not be read. An agency-level key is needed.`,
      );
    }
    if (/cgf media/i.test(own.name)) {
      await replaceRows(
        "calendar_events",
        { id: "text", title: "text", client_name: "text", starts_at: "timestamptz", source: "text" },
        [],
        "source = 'highlevel'",
      );
      return {
        status: "issues",
        message:
          "This HighLevel key can only read CGF Media's own location. Client appointments were left empty. An agency-level key is needed to read client subaccounts.",
      };
    }
    locations.push(own);
  } else if (!search.ok) {
    throw new Error(highlevelError(search.status, search.body, search.text));
  } else {
    let skip = 0;
    let body = search.body;
    for (let page = 0; page < 10; page += 1) {
      const rows = Array.isArray(body.locations) ? (body.locations as Record<string, unknown>[]) : [];
      for (const row of rows) {
        const id = String(row.id ?? row.locationId ?? "");
        const name = String(row.name ?? "");
        if (id && name) locations.push({ id, name });
      }
      if (rows.length < 100) break;
      skip += rows.length;
      body = await highlevel(`/locations/search?limit=100&skip=${skip}`);
    }
  }
  const start = Date.now() - 7 * 86400000;
  const end = Date.now() + 60 * 86400000;
  const events: Record<string, unknown>[] = [];
  const clientLocations = locations.filter((location) => !/cgf media/i.test(location.name));
  const failures: string[] = [];
  await eachLimit(clientLocations, 4, async (location) => {
    try {
      const calendarsBody = await highlevel(`/calendars/?locationId=${encodeURIComponent(location.id)}`);
      for (const calendar of Array.isArray(calendarsBody.calendars) ? (calendarsBody.calendars as Record<string, unknown>[]) : []) {
        const calendarId = String(calendar.id ?? "");
        if (!calendarId) continue;
        const eventsBody = await highlevel(
          `/calendars/events?locationId=${encodeURIComponent(location.id)}&calendarId=${encodeURIComponent(calendarId)}&startTime=${start}&endTime=${end}`,
        );
        for (const event of Array.isArray(eventsBody.events) ? (eventsBody.events as Record<string, unknown>[]) : []) {
          if (event.deleted === true) continue;
          events.push({
            id: String(event.id ?? crypto.randomUUID()),
            title: String(event.title ?? "HighLevel meeting"),
            client_name: matchClientLabel(location.name, clients) ?? location.name,
            starts_at: typeof event.startTime === "string" ? event.startTime : null,
            source: "highlevel",
          });
        }
      }
    } catch (error) {
      failures.push(error instanceof Error ? error.message : "Request failed");
    }
  });
  if (failures.length > 0 && failures.length === clientLocations.length) throw new Error(failures[0]);
  await replaceRows(
    "calendar_events",
    { id: "text", title: "text", client_name: "text", starts_at: "timestamptz", source: "text" },
    events,
    "source = 'highlevel'",
  );
  return {
    message: `${events.length} appointments across ${clientLocations.length} client accounts.${failures.length ? ` ${failures.length} accounts could not be read: ${failures[0]}` : ""}`,
    status: failures.length ? "issues" : "ok",
  };
}

type HealthRow = { source: SourceId; status: string; last_success_at: string | Date | null; updated_at: string | Date };

const HOUR_MS = 60 * 60 * 1000;

function isDue(row: HealthRow | undefined): boolean {
  if (!row) return true;
  const slot = latestScheduledSlot();
  const lastSuccess = row.last_success_at ? new Date(row.last_success_at).getTime() : 0;
  if (lastSuccess < slot.at.getTime()) return true;
  const sinceUpdate = Date.now() - new Date(row.updated_at).getTime();
  if (row.status === "error" || row.status === "issues") return sinceUpdate > HOUR_MS;
  return false;
}

async function dueSources(): Promise<SourceId[]> {
  const rows = await sql<HealthRow>("select source, status, last_success_at, updated_at from source_health");
  const health = new Map(rows.map((row) => [row.source, row]));
  return listSourceStates()
    .filter((source) => source.connected && source.id in JOBS && isDue(health.get(source.id)))
    .map((source) => source.id);
}

export async function getRefreshState(): Promise<{ running: boolean; due: boolean; updated: string | null }> {
  const lease = await sql<{ value: string }>("select value from app_meta where key = $1", [LEASE_KEY]);
  const latest = await sql<{ updated: string | Date | null }>("select max(last_success_at) as updated from source_health");
  return {
    running: (lease[0]?.value ?? "") > new Date().toISOString(),
    due: (await dueSources()).length > 0,
    updated: latest[0]?.updated ? new Date(latest[0].updated).toISOString() : null,
  };
}

const JOBS: Partial<Record<SourceId, (deadline: number, force: boolean) => Promise<JobResult>>> = {
  notion: refreshNotion,
  meta: (deadline, force) => syncMeta(force ? "manual" : "cron", deadline),
  fathom: refreshFathom,
  whatsapp: refreshWhatsApp,
  slack: refreshSlack,
  stripe: refreshStripe,
  highlevel: refreshHighLevel,
};

/** Only one run at a time. With `only`, those sources run even if they are not due. */
export async function runRefresh(only?: SourceId[]): Promise<{ started: boolean; results: Partial<Record<SourceId, JobResult | { message: string; status: "error" }>> }> {
  const deadline = Date.now() + SOFT_DEADLINE_MS;
  const claimed = await sql(
    `insert into app_meta (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value where app_meta.value <= $3
     returning key`,
    [LEASE_KEY, new Date(Date.now() + LEASE_MS).toISOString(), new Date().toISOString()],
  );
  const results: Awaited<ReturnType<typeof runRefresh>>["results"] = {};
  if (claimed.length === 0) return { started: false, results };

  const run = async (id: SourceId) => {
    const job = JOBS[id];
    if (!job) return;
    await mark(id, "refreshing", "Updating now.");
    try {
      const result = await job(deadline, Boolean(only));
      results[id] = result;
      await mark(id, result.status ?? "ok", result.message);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Update failed";
      results[id] = { message, status: "error" };
      await mark(id, "error", message);
    }
  };

  try {
    const connected = new Set(listSourceStates().filter((source) => source.connected).map((source) => source.id));
    const ids = only ? only.filter((id) => connected.has(id)) : await dueSources();
    // Every other source is matched to clients by name, so Client HUB has to land first.
    if (ids.includes("notion")) await run("notion");
    await Promise.all(ids.filter((id) => id !== "notion").map(run));
  } finally {
    await sql("delete from app_meta where key = $1", [LEASE_KEY]);
  }
  return { started: true, results };
}
