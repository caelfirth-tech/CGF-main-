import { sql } from "./db";
import { CLIENT_HUB_DATABASE_ID, AD_CHECKIN_DATABASE_ID } from "./notion";
import { normalizeName } from "./names";
import { listSourceStates, type SourceId } from "./sources";
import { syncNotionLive } from "./store";
import { syncMeta } from "./meta-sync";

export const TASKS_DATABASE_ID = "2e6dc466-5772-8114-9bce-e34e9693e80d";
export const CONTENT_FLOW_DATABASE_ID = "2e6dc466-5772-813c-90fa-d0de1622a044";

async function mark(source: SourceId, status: string, message: string, connected: boolean) {
  await sql(
    `insert into source_health (source, connected, status, message, last_success_at, updated_at)
     values ($1,$2,$3,$4, case when $3 = 'ok' then now() else null end, now())
     on conflict (source) do update set
       connected = excluded.connected,
       status = excluded.status,
       message = excluded.message,
       last_success_at = case when excluded.status = 'ok' then now() else source_health.last_success_at end,
       updated_at = now()`,
    [source, connected, status, message],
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

async function refreshNotionExtras() {
  const tasks = await notionQuery(TASKS_DATABASE_ID);
  await sql("delete from notion_tasks");
  for (const page of tasks) {
    await sql(
      `insert into notion_tasks (id, title, status, client_name, assignee, due_date, url)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [
        String(page.id),
        notionTitle(page, ["Name"]),
        notionSelect(page, "Status"),
        notionSelect(page, "Client"),
        notionSelect(page, "Assigned To"),
        isoDate(notionSelect(page, "Due Date")),
        typeof page.url === "string" ? page.url : null,
      ],
    );
  }
  const flow = await notionQuery(CONTENT_FLOW_DATABASE_ID);
  await sql("delete from content_flow");
  for (const page of flow) {
    await sql(
      `insert into content_flow (id, title, status, client_name, priority, url)
       values ($1,$2,$3,$4,$5,$6)`,
      [
        String(page.id),
        notionTitle(page, ["Video Name", "Name"]),
        notionSelect(page, "Status"),
        notionSelect(page, "Client"),
        notionSelect(page, "Priority"),
        typeof page.url === "string" ? page.url : null,
      ],
    );
  }
}

function isoDate(value: string | null): string | null {
  if (!value) return null;
  return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

async function clientNames(): Promise<string[]> {
  const rows = await sql<{ name: string }>("select name from clients where source = 'notion'");
  return rows.map((row) => row.name);
}

function matchClientName(text: string | null, clients: string[]): string | null {
  if (!text) return null;
  const haystack = normalizeName(text);
  return clients.find((name) => haystack.includes(normalizeName(name))) ?? null;
}

async function refreshFathom() {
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
    });
    const body = (await response.json()) as {
      items?: Record<string, unknown>[];
      meetings?: Record<string, unknown>[];
      next_cursor?: string | null;
      message?: string;
    };
    if (!response.ok) throw new Error(body.message || `Fathom request failed (${response.status})`);
    meetings.push(...(body.items ?? body.meetings ?? []));
    cursor = body.next_cursor ?? undefined;
    if (!cursor) break;
  }
  await sql("delete from fathom_meetings");
  for (const meeting of meetings) {
    const title = String(meeting.title ?? meeting.meeting_title ?? "Meeting");
    const summary = meeting.default_summary;
    const summaryText =
      typeof meeting.summary === "string"
        ? meeting.summary
        : summary && typeof summary === "object" && typeof (summary as { markdown_formatted?: unknown }).markdown_formatted === "string"
          ? (summary as { markdown_formatted: string }).markdown_formatted
          : null;
    await sql(
      `insert into fathom_meetings (id, title, client_name, started_at, summary, url)
       values ($1,$2,$3,$4,$5,$6)`,
      [
        String(meeting.recording_id ?? meeting.id ?? crypto.randomUUID()),
        title,
        matchClientName(title, clients),
        typeof meeting.recording_start_time === "string"
          ? meeting.recording_start_time
          : typeof meeting.created_at === "string"
            ? meeting.created_at
            : null,
        summaryText,
        typeof meeting.url === "string" ? meeting.url : typeof meeting.share_url === "string" ? meeting.share_url : null,
      ],
    );
  }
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
  });
  const body = (await response.json()) as Record<string, unknown> & { message?: string; error_message?: string };
  if (!response.ok || body.success === false) {
    throw new Error(body.message || body.error_message || `2Chat request failed (${response.status})`);
  }
  return body;
}

async function refreshWhatsApp() {
  const clients = await clientNames();
  const numbersBody = await twoChat("/open/whatsapp/get-numbers?status=connected&page_number=0&results_per_page=50");
  const numbers = Array.isArray(numbersBody.numbers) ? (numbersBody.numbers as Record<string, unknown>[]) : [];
  const staffPhones = new Set(
    numbers
      .map((row) => String(row.phone_number ?? "").replace(/\D/g, ""))
      .filter(Boolean),
  );
  staffPhones.add("17052414362");
  await sql("delete from whatsapp_threads");
  for (const number of numbers) {
    const phone = String(number.phone_number ?? "");
    if (!phone) continue;
    const groupsBody = await twoChat(`/open/whatsapp/groups/${encodeURIComponent(phone)}`);
    const groups = Array.isArray(groupsBody.data) ? (groupsBody.data as Record<string, unknown>[]) : [];
    for (const group of groups) {
      const groupName = String(group.wa_group_name ?? group.name ?? "");
      const clientLabel = clientGroupName(groupName);
      if (!clientLabel) continue;
      const uuid = String(group.uuid ?? "");
      if (!uuid) continue;
      let lastMessage: string | null = null;
      let lastAt: string | null = null;
      let waiting = false;
      try {
        const messagesBody = await twoChat(`/open/whatsapp/groups/messages/${encodeURIComponent(uuid)}?page_number=0`);
        const messages = Array.isArray(messagesBody.messages) ? (messagesBody.messages as Record<string, unknown>[]) : [];
        const latest = messages.find((message) => message.sent_by !== "api") ?? messages[0];
        if (latest) {
          const payload = latest.message && typeof latest.message === "object" ? (latest.message as { text?: unknown }) : null;
          lastMessage = typeof payload?.text === "string" ? payload.text.slice(0, 280) : null;
          lastAt = typeof latest.created_at === "string" ? latest.created_at : null;
          const participant = latest.participant && typeof latest.participant === "object" ? (latest.participant as { phone_number?: unknown; pushname?: unknown }) : null;
          const sender = String(participant?.phone_number ?? "").replace(/\D/g, "");
          const pushname = String(participant?.pushname ?? "");
          const fromStaff = latest.sent_by === "api" || staffPhones.has(sender) || /cgf|cael firth/i.test(pushname);
          waiting = Boolean(latest.sent_by !== "api" && !fromStaff);
        }
      } catch {
        // Keep the group even if its latest messages cannot be read.
      }
      await sql(
        `insert into whatsapp_threads (id, name, client_name, last_message, last_message_at, waiting_on_us)
         values ($1,$2,$3,$4,$5,$6)`,
        [uuid, groupName, matchClientName(clientLabel, clients) ?? clientLabel, lastMessage, lastAt, waiting],
      );
    }
  }
}

async function refreshSlack() {
  const key = process.env.SLACK_BOT_TOKEN?.trim() ?? "";
  const response = await fetch("https://slack.com/api/conversations.history?channel=C0CFBKJJ030&limit=20", {
    headers: { Authorization: `Bearer ${key}` },
    cache: "no-store",
  });
  const body = (await response.json()) as { ok?: boolean; messages?: Record<string, unknown>[]; error?: string };
  if (!body.ok) throw new Error(body.error || "Slack request failed");
  await sql("delete from slack_posts");
  for (const message of body.messages ?? []) {
    await sql(
      `insert into slack_posts (id, channel, author, text, posted_at) values ($1,$2,$3,$4,to_timestamp($5))`,
      [
        String(message.ts ?? crypto.randomUUID()),
        "6-daily-standup",
        typeof message.user === "string" ? message.user : null,
        typeof message.text === "string" ? message.text : null,
        Number(message.ts ?? 0),
      ],
    );
  }
}

async function refreshStripe() {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  const clients = await clientNames();
  const charges: {
    id?: string;
    amount?: number;
    amount_captured?: number;
    paid?: boolean;
    refunded?: boolean;
    created?: number;
    currency?: string;
    customer?: string | null;
    description?: string | null;
    billing_details?: { name?: string | null; email?: string | null };
    receipt_email?: string | null;
  }[] = [];
  let startingAfter: string | undefined;
  for (let page = 0; page < 5; page += 1) {
    const url = new URL("https://api.stripe.com/v1/charges");
    url.searchParams.set("limit", "100");
    if (startingAfter) url.searchParams.set("starting_after", startingAfter);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
    });
    const body = (await response.json()) as { data?: typeof charges; has_more?: boolean; error?: { message?: string } };
    if (!response.ok) throw new Error(body.error?.message || `Stripe request failed (${response.status})`);
    const rows = body.data ?? [];
    charges.push(...rows);
    startingAfter = rows.at(-1)?.id;
    if (!body.has_more || !startingAfter) break;
  }
  const paid = charges.filter((charge) => charge.paid && !charge.refunded && Number(charge.amount_captured ?? charge.amount ?? 0) > 0);
  const total = paid.reduce((sum, charge) => sum + Number(charge.amount_captured ?? charge.amount ?? 0), 0) / 100;
  await sql(
    `insert into executive_finance (key, value, source, updated_at)
     values ('stripe_recent_charges', $1::jsonb, 'stripe', now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [JSON.stringify({ count: paid.length, amount: total })],
  );

  const customerNames = new Map<string, string>();
  await sql("delete from stripe_client_payments");
  for (const charge of paid) {
    let clientName = charge.billing_details?.name ?? null;
    if (charge.customer) {
      if (!customerNames.has(charge.customer)) {
        const customerResponse = await fetch(`https://api.stripe.com/v1/customers/${encodeURIComponent(charge.customer)}`, {
          headers: { Authorization: `Bearer ${key}` },
          cache: "no-store",
        });
        const customer = (await customerResponse.json()) as { name?: string | null; email?: string | null };
        customerNames.set(charge.customer, customer.name || customer.email || "");
      }
      clientName = customerNames.get(charge.customer) || clientName;
    }
    const matched = matchClientName(clientName, clients) ?? matchClientName(charge.receipt_email ?? charge.billing_details?.email ?? null, clients);
    await sql(
      `insert into stripe_client_payments (id, client_name, client_slug, amount, currency, paid_at, status)
       values ($1,$2,$3,$4,$5,to_timestamp($6),$7)`,
      [
        charge.id ?? crypto.randomUUID(),
        matched ?? clientName,
        matched ? (await sql<{ slug: string }>("select slug from clients where name = $1", [matched]))[0]?.slug ?? null : null,
        Number(charge.amount_captured ?? charge.amount ?? 0) / 100,
        (charge.currency ?? "cad").toUpperCase(),
        charge.created ?? 0,
        "paid",
      ],
    );
  }
}

async function highlevel(path: string): Promise<Record<string, unknown>> {
  const key = process.env.HIGHLEVEL_API_KEY?.trim() ?? "";
  const response = await fetch(`https://services.leadconnectorhq.com${path}`, {
    headers: { Authorization: `Bearer ${key}`, Version: "2021-07-28", Accept: "application/json" },
    cache: "no-store",
  });
  const body = (await response.json()) as Record<string, unknown> & { message?: string; error?: string };
  if (!response.ok) throw new Error(body.message || body.error || `HighLevel request failed (${response.status})`);
  return body;
}

async function refreshHighLevel() {
  const clients = await clientNames();
  const locations: { id: string; name: string }[] = [];
  let skip = 0;
  for (let page = 0; page < 10; page += 1) {
    const body = await highlevel(`/locations/search?limit=100&skip=${skip}`);
    const rows = Array.isArray(body.locations) ? (body.locations as Record<string, unknown>[]) : [];
    for (const row of rows) {
      const id = String(row.id ?? row.locationId ?? "");
      const name = String(row.name ?? "");
      if (id && name) locations.push({ id, name });
    }
    if (rows.length < 100) break;
    skip += rows.length;
  }
  const start = Date.now() - 7 * 86400000;
  const end = Date.now() + 60 * 86400000;
  await sql("delete from calendar_events where source = 'highlevel'");
  for (const location of locations) {
    if (/cgf media/i.test(location.name)) continue;
    const calendarsBody = await highlevel(`/calendars/?locationId=${encodeURIComponent(location.id)}`);
    const calendars = Array.isArray(calendarsBody.calendars) ? (calendarsBody.calendars as Record<string, unknown>[]) : [];
    for (const calendar of calendars) {
      const calendarId = String(calendar.id ?? "");
      if (!calendarId) continue;
      const eventsBody = await highlevel(
        `/calendars/events?locationId=${encodeURIComponent(location.id)}&calendarId=${encodeURIComponent(calendarId)}&startTime=${start}&endTime=${end}`,
      );
      const events = Array.isArray(eventsBody.events) ? (eventsBody.events as Record<string, unknown>[]) : [];
      for (const event of events) {
        if (event.deleted === true) continue;
        const title = String(event.title ?? "HighLevel meeting");
        await sql(
          `insert into calendar_events (id, title, client_name, starts_at, source, url) values ($1,$2,$3,$4,'highlevel',$5)`,
          [
            String(event.id ?? crypto.randomUUID()),
            title,
            matchClientName(location.name, clients) ?? location.name,
            typeof event.startTime === "string" ? event.startTime : null,
            null,
          ],
        );
      }
    }
  }
}

export async function refreshAllSources(): Promise<void> {
  const states = listSourceStates();
  for (const source of states) {
    if (!source.connected) {
      await mark(source.id, "not_connected", `${source.label} is not connected.`, false);
    }
  }

  if (process.env.META_ACCESS_TOKEN?.trim()) {
    try {
      const result = await syncMeta("cron");
      await mark("meta", result.ok ? "ok" : "error", result.message, true);
    } catch (error) {
      await mark("meta", "error", error instanceof Error ? error.message : "Meta sync failed", true);
    }
  }

  if (process.env.NOTION_TOKEN?.trim()) {
    try {
      const notion = await syncNotionLive();
      await refreshNotionExtras();
      await mark("notion", "ok", notion.message, true);
    } catch (error) {
      await mark("notion", "error", error instanceof Error ? error.message : "Notion sync failed", true);
    }
  }

  const jobs: [SourceId, () => Promise<void>][] = [
    ["fathom", refreshFathom],
    ["whatsapp", refreshWhatsApp],
    ["slack", refreshSlack],
    ["stripe", refreshStripe],
    ["highlevel", refreshHighLevel],
  ];
  for (const [id, job] of jobs) {
    if (!states.find((source) => source.id === id)?.connected) continue;
    try {
      await job();
      await mark(id, "ok", `${id} refreshed.`, true);
    } catch (error) {
      await mark(id, "error", error instanceof Error ? error.message : `${id} refresh failed`, true);
    }
  }

  void CLIENT_HUB_DATABASE_ID;
  void AD_CHECKIN_DATABASE_ID;
}
