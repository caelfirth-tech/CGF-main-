import { requireIdentity } from "../../../../cursor/identity";
import { sql } from "@/lib/db";
import { ready } from "@/lib/queries";

export const dynamic = "force-dynamic";

const KINDS = new Set(["next", "launch", "decision"]);

export async function POST(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const body = (await request.json()) as {
    kind?: string;
    title?: string;
    detail?: string;
    status?: string;
    clientSlug?: string;
  };
  if (!body.kind || !KINDS.has(body.kind) || !body.title?.trim()) {
    return Response.json({ error: "invalid item" }, { status: 400 });
  }
  await ready();
  const id = `media_${Date.now()}`;
  await sql(
    `insert into media_items (id, kind, title, detail, status, client_slug, sort_order)
     values ($1,$2,$3,$4,$5,$6,100)`,
    [id, body.kind, body.title.trim().slice(0, 200), body.detail?.slice(0, 500) ?? null, body.status ?? "open", body.clientSlug ?? null],
  );
  return Response.json({ ok: true, id }, { headers: { "cache-control": "private, no-store" } });
}
