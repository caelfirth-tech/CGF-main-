import { sql } from "./db";
import { normalizeName, slugify } from "./names";

function asRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload.filter((row) => row && typeof row === "object") as Record<string, unknown>[];
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    for (const key of ["results", "rows", "data", "items", "meetings", "threads", "payments", "leads"]) {
      if (Array.isArray(record[key])) return asRows(record[key]);
    }
  }
  return [];
}

function text(value: unknown): string | null {
  if (value == null) return null;
  const out = String(value).trim();
  return out || null;
}

function isoDate(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  return null;
}

async function clientSlugFor(name: string | null): Promise<string | null> {
  if (!name) return null;
  const rows = await sql<{ slug: string; name: string }>("select slug, name from clients");
  const key = normalizeName(name);
  return rows.find((row) => normalizeName(row.name) === key)?.slug ?? null;
}

export async function ingestOpsPayload(payload: {
  notionTasks?: unknown;
  notionContentFlow?: unknown;
  fathomMeetings?: unknown;
  whatsappThreads?: unknown;
  highlevelMeetings?: unknown;
  stripeClientPayments?: unknown;
  trackerLeadStages?: unknown;
}): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};

  const tasks = asRows(payload.notionTasks);
  if (tasks.length) {
    await sql("delete from notion_tasks");
    for (const row of tasks) {
      const title = text(row.title ?? row.Name ?? row.name);
      if (!title) continue;
      await sql(
        `insert into notion_tasks (id, title, status, client_name, assignee, due_date, url)
         values ($1,$2,$3,$4,$5,$6,$7)`,
        [
          text(row.id) ?? `task_${slugify(title)}_${counts.notionTasks ?? 0}`,
          title,
          text(row.status ?? row.Status),
          text(row.client_name ?? row.client ?? row.Client),
          text(row.assignee ?? row.AssignedTo),
          isoDate(row.due_date ?? row.dueDate),
          text(row.url),
        ],
      );
      counts.notionTasks = (counts.notionTasks ?? 0) + 1;
    }
  }

  const flow = asRows(payload.notionContentFlow);
  if (flow.length) {
    await sql("delete from content_flow");
    for (const row of flow) {
      const title = text(row.title ?? row["Video Name"] ?? row.name);
      if (!title) continue;
      await sql(
        `insert into content_flow (id, title, status, client_name, priority, url) values ($1,$2,$3,$4,$5,$6)`,
        [
          text(row.id) ?? `flow_${slugify(title)}`,
          title,
          text(row.status ?? row.Status),
          text(row.client_name ?? row.client ?? row.Client),
          text(row.priority ?? row.Priority),
          text(row.url),
        ],
      );
      counts.notionContentFlow = (counts.notionContentFlow ?? 0) + 1;
    }
  }

  const meetings = asRows(payload.fathomMeetings);
  if (meetings.length) {
    await sql("delete from fathom_meetings");
    for (const row of meetings) {
      await sql(
        `insert into fathom_meetings (id, title, client_name, started_at, summary, url) values ($1,$2,$3,$4,$5,$6)`,
        [
          text(row.id) ?? crypto.randomUUID(),
          text(row.title) ?? "Meeting",
          text(row.client_name ?? row.client),
          text(row.started_at ?? row.startedAt),
          text(row.summary ?? row.notes),
          text(row.url),
        ],
      );
      counts.fathomMeetings = (counts.fathomMeetings ?? 0) + 1;
    }
  }

  const threads = asRows(payload.whatsappThreads);
  if (threads.length) {
    await sql("delete from whatsapp_threads");
    for (const row of threads) {
      const name = text(row.name ?? row.client_name);
      if (!name) continue;
      await sql(
        `insert into whatsapp_threads (id, name, client_name, last_message, last_message_at, waiting_on_us)
         values ($1,$2,$3,$4,$5,$6)`,
        [
          text(row.id) ?? slugify(name),
          name,
          text(row.client_name) ?? name,
          text(row.last_message ?? row.lastMessage),
          text(row.last_message_at ?? row.lastMessageAt),
          Boolean(row.waiting_on_us ?? row.waitingOnUs),
        ],
      );
      counts.whatsappThreads = (counts.whatsappThreads ?? 0) + 1;
    }
  }

  const ghl = asRows(payload.highlevelMeetings);
  if (ghl.length) {
    await sql("delete from calendar_events where source = 'highlevel'");
    for (const row of ghl) {
      const title = text(row.title ?? row.name);
      if (!title) continue;
      await sql(
        `insert into calendar_events (id, title, client_name, starts_at, source, url) values ($1,$2,$3,$4,'highlevel',$5)`,
        [text(row.id) ?? crypto.randomUUID(), title, text(row.client_name ?? row.client), text(row.starts_at ?? row.startTime), text(row.url)],
      );
      counts.highlevelMeetings = (counts.highlevelMeetings ?? 0) + 1;
    }
  }

  const payments = asRows(payload.stripeClientPayments);
  if (payments.length) {
    await sql("delete from stripe_client_payments");
    for (const row of payments) {
      const clientName = text(row.client_name ?? row.client);
      await sql(
        `insert into stripe_client_payments (id, client_name, client_slug, amount, currency, paid_at, status)
         values ($1,$2,$3,$4,$5,$6,$7)`,
        [
          text(row.id) ?? crypto.randomUUID(),
          clientName,
          await clientSlugFor(clientName),
          row.amount == null ? null : Number(row.amount),
          text(row.currency) ?? "CAD",
          text(row.paid_at ?? row.paidAt),
          text(row.status) ?? "paid",
        ],
      );
      counts.stripeClientPayments = (counts.stripeClientPayments ?? 0) + 1;
    }
  }

  const leads = asRows(payload.trackerLeadStages);
  if (leads.length) {
    await sql("delete from tracker_lead_stages");
    for (const row of leads) {
      const clientName = text(row.client_name ?? row.client);
      await sql(
        `insert into tracker_lead_stages (id, client_name, client_slug, lead_name, stage) values ($1,$2,$3,$4,$5)`,
        [
          text(row.id) ?? crypto.randomUUID(),
          clientName,
          await clientSlugFor(clientName),
          text(row.lead_name ?? row.name),
          text(row.stage ?? row.Stage),
        ],
      );
      counts.trackerLeadStages = (counts.trackerLeadStages ?? 0) + 1;
    }
  }

  return counts;
}
