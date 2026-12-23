import { sql } from "./db";
import { CLIENT_HUB_DATABASE_ID, AD_CHECKIN_DATABASE_ID } from "./notion";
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
        notionSelect(page, "Due Date")?.slice(0, 10) ?? null,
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

async function refreshFathom() {
  const key = process.env.FATHOM_API_KEY?.trim() ?? "";
  const response = await fetch("https://api.fathom.ai/external/v1/meetings", {
    headers: { "X-Api-Key": key },
    cache: "no-store",
  });
  const body = (await response.json()) as { items?: Record<string, unknown>[]; meetings?: Record<string, unknown>[]; message?: string };
  if (!response.ok) throw new Error(body.message || `Fathom request failed (${response.status})`);
  const meetings = body.items ?? body.meetings ?? [];
  await sql("delete from fathom_meetings");
  for (const meeting of meetings.slice(0, 100)) {
    await sql(
      `insert into fathom_meetings (id, title, client_name, started_at, summary, url)
       values ($1,$2,$3,$4,$5,$6)`,
      [
        String(meeting.id ?? meeting.recording_id ?? crypto.randomUUID()),
        String(meeting.title ?? meeting.meeting_title ?? "Meeting"),
        typeof meeting.client_name === "string" ? meeting.client_name : null,
        typeof meeting.created_at === "string" ? meeting.created_at : typeof meeting.started_at === "string" ? meeting.started_at : null,
        typeof meeting.summary === "string" ? meeting.summary : typeof meeting.default_summary === "string" ? meeting.default_summary : null,
        typeof meeting.url === "string" ? meeting.url : typeof meeting.share_url === "string" ? meeting.share_url : null,
      ],
    );
  }
}

async function refreshWhatsApp() {
  const key = process.env.TWOCHAT_API_KEY?.trim() ?? "";
  const response = await fetch("https://api.p.2chat.io/open/whatsapp/get-groups", {
    headers: { "X-User-API-Key": key },
    cache: "no-store",
  });
  const body = (await response.json()) as { data?: Record<string, unknown>[]; groups?: Record<string, unknown>[]; message?: string };
  if (!response.ok) throw new Error(body.message || `2Chat request failed (${response.status})`);
  const groups = body.data ?? body.groups ?? [];
  await sql("delete from whatsapp_threads");
  for (const group of groups.slice(0, 200)) {
    await sql(
      `insert into whatsapp_threads (id, name, client_name, last_message, last_message_at, waiting_on_us)
       values ($1,$2,$3,$4,$5,$6)`,
      [
        String(group.uuid ?? group.id ?? group.name),
        String(group.name ?? "WhatsApp group"),
        String(group.name ?? ""),
        typeof group.last_message === "string" ? group.last_message : null,
        typeof group.last_message_at === "string" ? group.last_message_at : null,
        false,
      ],
    );
  }
}

async function refreshClickUp() {
  const key = process.env.CLICKUP_API_TOKEN?.trim() ?? "";
  const response = await fetch("https://api.clickup.com/api/v2/team", {
    headers: { Authorization: key },
    cache: "no-store",
  });
  const body = (await response.json()) as { teams?: { id: string }[]; err?: string };
  if (!response.ok) throw new Error(body.err || `ClickUp request failed (${response.status})`);
  const teamId = body.teams?.[0]?.id;
  if (!teamId) return;
  const tasksResponse = await fetch(`https://api.clickup.com/api/v2/team/${teamId}/task?include_closed=false`, {
    headers: { Authorization: key },
    cache: "no-store",
  });
  const tasksBody = (await tasksResponse.json()) as { tasks?: Record<string, unknown>[]; err?: string };
  if (!tasksResponse.ok) throw new Error(tasksBody.err || `ClickUp tasks failed (${tasksResponse.status})`);
  await sql("delete from clickup_tasks");
  for (const task of tasksBody.tasks ?? []) {
    const status = task.status && typeof task.status === "object" ? String((task.status as { status?: string }).status ?? "") : null;
    const list = task.list && typeof task.list === "object" ? String((task.list as { name?: string }).name ?? "") : null;
    await sql(
      `insert into clickup_tasks (id, title, status, list_name, url) values ($1,$2,$3,$4,$5)`,
      [String(task.id), String(task.name ?? "Task"), status, list, typeof task.url === "string" ? task.url : null],
    );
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
  const response = await fetch("https://api.stripe.com/v1/charges?limit=100", {
    headers: { Authorization: `Bearer ${key}` },
    cache: "no-store",
  });
  const body = (await response.json()) as { data?: { amount?: number; paid?: boolean; created?: number }[]; error?: { message?: string } };
  if (!response.ok) throw new Error(body.error?.message || `Stripe request failed (${response.status})`);
  const paid = (body.data ?? []).filter((charge) => charge.paid);
  const total = paid.reduce((sum, charge) => sum + Number(charge.amount ?? 0), 0) / 100;
  await sql(
    `insert into executive_finance (key, value, source, updated_at)
     values ('stripe_recent_charges', $1::jsonb, 'stripe', now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [JSON.stringify({ count: paid.length, amount: total })],
  );
}

async function refreshHighLevel() {
  const key = process.env.HIGHLEVEL_API_KEY?.trim() ?? "";
  const response = await fetch("https://services.leadconnectorhq.com/locations/search?limit=1", {
    headers: { Authorization: `Bearer ${key}`, Version: "2021-07-28" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`HighLevel request failed (${response.status})`);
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
    ["clickup", refreshClickUp],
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
