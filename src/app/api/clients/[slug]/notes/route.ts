import { requireApiSession } from "@/lib/roles";
import { sql } from "@/lib/db";
import { ready } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const session = await requireApiSession(request);
  if (session instanceof Response) return session;
  const { slug } = await context.params;
  if (!/^[a-z0-9-]+$/.test(slug)) return Response.json({ error: "invalid client" }, { status: 400 });
  const body = (await request.json()) as { body?: string };
  const text = body.body?.trim() ?? "";
  if (!text) return Response.json({ error: "note required" }, { status: 400 });
  await ready();
  const client = await sql<{ slug: string }>("select slug from clients where slug = $1", [slug]);
  if (!client[0]) return Response.json({ error: "not found" }, { status: 404 });
  const id = `note_${Date.now()}`;
  await sql(
    "insert into app_notes (id, client_slug, body, created_by) values ($1, $2, $3, $4)",
    [id, slug, text.slice(0, 2000), session.email || session.name],
  );
  return Response.json({ ok: true, id }, { headers: { "cache-control": "private, no-store" } });
}
