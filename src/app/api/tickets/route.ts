import { requireApiSession } from "@/lib/roles";
import { sql } from "@/lib/db";
import { ready } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const session = await requireApiSession(request);
  if (session instanceof Response) return session;
  const body = (await request.json()) as { title?: string; detail?: string; clientSlug?: string };
  if (!body.title?.trim()) {
    return Response.json({ error: "title required" }, { status: 400 });
  }
  await ready();
  const id = `tix_${Date.now()}`;
  await sql(
    `insert into app_tickets (id, title, detail, client_slug, status, created_by) values ($1,$2,$3,$4,'open',$5)`,
    [id, body.title.trim().slice(0, 200), body.detail?.slice(0, 1000) ?? null, body.clientSlug && /^[a-z0-9-]+$/.test(body.clientSlug) ? body.clientSlug : null, session.email || session.name],
  );
  return Response.json({ ok: true, id }, { headers: { "cache-control": "private, no-store" } });
}
