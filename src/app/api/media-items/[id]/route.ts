import { requireIdentity } from "../../../../../cursor/identity";
import { sql } from "@/lib/db";
import { ready } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  if (!/^media_[A-Za-z0-9_]+$/.test(id)) {
    return Response.json({ error: "invalid item" }, { status: 400 });
  }
  const body = (await request.json()) as { title?: string; detail?: string; status?: string };
  await ready();
  await sql(
    `update media_items set
       title = coalesce($2, title),
       detail = coalesce($3, detail),
       status = coalesce($4, status),
       updated_at = now()
     where id = $1`,
    [id, body.title?.slice(0, 200) ?? null, body.detail?.slice(0, 500) ?? null, body.status ?? null],
  );
  return Response.json({ ok: true }, { headers: { "cache-control": "private, no-store" } });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  if (!/^media_[A-Za-z0-9_]+$/.test(id)) {
    return Response.json({ error: "invalid item" }, { status: 400 });
  }
  await ready();
  await sql("delete from media_items where id = $1", [id]);
  return Response.json({ ok: true }, { headers: { "cache-control": "private, no-store" } });
}
