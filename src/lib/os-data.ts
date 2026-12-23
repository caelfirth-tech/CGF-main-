import { sql } from "./db";
import { ready } from "./queries";
import { listSourceStates } from "./sources";
import type { SessionViewer } from "./roles";

function placeholderDate(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  const iso =
    value instanceof Date
      ? value.toISOString().slice(0, 10)
      : /^\d{4}-\d{2}-\d{2}/.test(String(value).trim())
        ? String(value).trim().slice(0, 10)
        : null;
  if (!iso) return null;
  return iso < "2010-01-01" ? null : iso;
}

export async function getSourceHealth() {
  await ready();
  const rows = await sql<{ source: string; connected: boolean; status: string; message: string | null; last_success_at: string | Date | null }>(
    "select source, connected, status, message, last_success_at from source_health",
  );
  const byId = new Map(rows.map((row) => [row.source, row]));
  return listSourceStates().map((source) => ({
    ...source,
    status: source.connected ? byId.get(source.id)?.status ?? "pending" : "not_connected",
    message: source.connected ? byId.get(source.id)?.message ?? "Waiting for the first update." : `${source.label} is not connected.`,
    lastSuccessAt: byId.get(source.id)?.last_success_at ? new Date(byId.get(source.id)!.last_success_at as string).toISOString() : null,
  }));
}

export async function getClientCashRows() {
  await ready();
  const rows = await sql<{
    slug: string;
    name: string;
    lifecycle: string;
    stage: string;
    hub_status: string | null;
    cash_collected: string | number | null;
    billing_status: string | null;
    contract_label: string | null;
    end_date: string | Date | null;
    defcon: string | null;
    csm_name: string | null;
  }>(
    `select slug, name, lifecycle, stage, hub_status, cash_collected, billing_status, contract_label, end_date, defcon, csm_name
     from clients where source = 'notion' order by name`,
  );
  return rows.map((row) => ({
    slug: row.slug,
    name: row.name,
    lifecycle: row.lifecycle,
    stage: row.stage,
    status: row.hub_status,
    paid: row.cash_collected == null ? null : Number(row.cash_collected),
    billingStatus: row.billing_status,
    contractLabel: row.contract_label,
    renewalDate: placeholderDate(row.end_date),
    defcon: row.defcon,
    csmName: row.csm_name && !row.csm_name.includes("user://") ? row.csm_name : null,
    owed: null as number | null,
    upsell: null as string | null,
    health: healthFromClient(row.lifecycle, row.defcon, row.billing_status),
  }));
}

function healthFromClient(lifecycle: string, defcon: string | null, billing: string | null): "good" | "warn" | "bad" | "idle" {
  if ((defcon ?? "").startsWith("1") || lifecycle === "churned") return "bad";
  if ((defcon ?? "").startsWith("2") || lifecycle === "paused" || billing === "Due") return "warn";
  if ((defcon ?? "").startsWith("3") || lifecycle === "active") return "good";
  return "idle";
}

function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const target = Date.parse(`${iso}T00:00:00Z`);
  if (!Number.isFinite(target)) return null;
  return Math.round((target - Date.now()) / 86400000);
}

export async function getOverview(session: SessionViewer) {
  const clients = await getClientCashRows();
  await ready();
  const waiting = await sql<{ id: string; name: string; last_message: string | null }>(
    "select id, name, last_message from whatsapp_threads where waiting_on_us = true order by name",
  );
  const attention = clients
    .filter(
      (client) =>
        (client.defcon ?? "").startsWith("1") || client.billingStatus === "Due" || client.lifecycle === "paused",
    )
    .map((client) => ({
      slug: client.slug,
      name: client.name,
      health: client.health,
      reason:
        (client.defcon ?? "").startsWith("1")
          ? "DEFCON 1"
          : client.billingStatus === "Due"
            ? "Billing due"
            : "Paused",
    }));
  const renewals = clients
    .map((client) => ({ ...client, days: daysUntil(client.renewalDate) }))
    .filter((client) => client.days != null && client.days >= 0 && client.days <= 60)
    .sort((a, b) => (a.days ?? 0) - (b.days ?? 0));
  return {
    role: session.role,
    active: clients.filter((client) => client.lifecycle === "active").length,
    attention,
    waiting,
    renewals,
    clients,
  };
}

export async function getWatchlist() {
  const clients = await getClientCashRows();
  return clients
    .filter((client) => (client.defcon ?? "").startsWith("1") || client.billingStatus === "Due" || client.lifecycle === "paused")
    .map((client) => ({
      ...client,
      reason:
        (client.defcon ?? "").startsWith("1")
          ? "DEFCON 1 Act Now"
          : client.billingStatus === "Due"
            ? "Billing due"
            : "Paused",
    }));
}

export async function getTasksPage() {
  await ready();
  const notion = await sql<{ id: string; title: string; status: string | null; client_name: string | null; assignee: string | null; url: string | null }>(
    "select id, title, status, client_name, assignee, url from notion_tasks order by title",
  );
  const flow = await sql<{ id: string; title: string; status: string | null; client_name: string | null; priority: string | null; url: string | null }>(
    "select id, title, status, client_name, priority, url from content_flow order by title",
  );
  return { notion, flow };
}

export async function getMeetings() {
  await ready();
  const fathom = await sql<{ id: string; title: string | null; client_name: string | null; started_at: string | Date | null; summary: string | null; url: string | null }>(
    "select id, title, client_name, started_at, summary, url from fathom_meetings order by started_at desc nulls last",
  );
  const highlevel = await sql<{ id: string; title: string | null; client_name: string | null; starts_at: string | Date | null }>(
    "select id, title, client_name, starts_at from calendar_events where source = 'highlevel' order by starts_at desc nulls last",
  );
  return [
    ...fathom.map((meeting) => ({ ...meeting, source: "Fathom" })),
    ...highlevel.map((event) => ({
      id: event.id,
      title: event.title,
      client_name: event.client_name,
      started_at: event.starts_at,
      summary: "HighLevel appointment",
      url: null,
      source: "HighLevel",
    })),
  ];
}

export async function getWhatsApp() {
  await ready();
  return sql<{ id: string; name: string; last_message: string | null; waiting_on_us: boolean }>(
    "select id, name, last_message, waiting_on_us from whatsapp_threads order by name",
  );
}

export async function getTickets() {
  await ready();
  return sql<{ id: string; title: string; detail: string | null; client_slug: string | null; status: string; created_at: string | Date }>(
    "select id, title, detail, client_slug, status, created_at from app_tickets order by created_at desc",
  );
}

export async function getExecutiveMoney() {
  await ready();
  const stripe = await sql<{ value: { count?: number; totals?: Record<string, number> } }>(
    "select value from executive_finance where key = 'stripe_recent_charges'",
  );
  return {
    stripe: stripe[0]?.value ?? null,
    quickbooks: null as null,
  };
}

export async function getClientWorkspace(slug: string) {
  const clients = await getClientCashRows();
  const client = clients.find((row) => row.slug === slug);
  if (!client) return null;
  await ready();
  const notes = await sql<{ id: string; body: string; created_at: string | Date }>(
    "select id, body, created_at from app_notes where client_slug = $1 order by created_at desc",
    [slug],
  );
  const hub = await sql<{
    trade: string | null;
    offer: string | null;
    service_area: string | null;
    checkin_notes: string | null;
    notion_url: string | null;
    stat_sheet_url: string | null;
    drive_url: string | null;
  }>("select trade, offer, service_area, checkin_notes, notion_url, stat_sheet_url, drive_url from clients where slug = $1", [slug]);
  return { client, notes, hub: hub[0] ?? null };
}
