import { requireIdentity } from "../../../../../cursor/identity";
import { sql } from "@/lib/db";
import { EXCLUDED_META_ACCOUNT_IDS } from "@/lib/names";
import { ready } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  if (!/^acc_[A-Za-z0-9_]+$/.test(id)) {
    return Response.json({ error: "invalid account" }, { status: 400 });
  }
  if (EXCLUDED_META_ACCOUNT_IDS.has(id.slice("acc_".length))) {
    return Response.json({ error: "not found" }, { status: 404 });
  }
  const body = (await request.json()) as {
    shownAs?: string;
    displayName?: string | null;
    clientSlug?: string | null;
    reset?: boolean;
    hidden?: boolean;
  };
  await ready();
  const account = await sql<{ id: string; name: string }>("select id, name from ad_accounts where id = $1", [id]);
  if (!account[0]) return Response.json({ error: "not found" }, { status: 404 });

  if (body.reset) {
    await sql(
      `update ad_accounts set shown_as = 'auto', display_name = null, hidden = false where id = $1`,
      [id],
    );
    return Response.json({ ok: true }, { headers: { "cache-control": "private, no-store" } });
  }

  let clientId: string | null | undefined;
  if (body.clientSlug === null) clientId = null;
  if (typeof body.clientSlug === "string") {
    if (!/^[a-z0-9-]+$/.test(body.clientSlug)) {
      return Response.json({ error: "invalid client" }, { status: 400 });
    }
    const client = await sql<{ id: string }>("select id from clients where slug = $1", [body.clientSlug]);
    if (!client[0]) return Response.json({ error: "client not found" }, { status: 404 });
    clientId = client[0].id;
  }

  const shownAs = body.shownAs;
  if (shownAs && !["auto", "manual", "hidden"].includes(shownAs)) {
    return Response.json({ error: "invalid shown as" }, { status: 400 });
  }
  const hidden = body.hidden ?? shownAs === "hidden";
  await sql(
    `update ad_accounts set
       shown_as = coalesce($2, shown_as),
       display_name = case when $3::boolean then $4 else display_name end,
       hidden = coalesce($5, hidden),
       client_id = case when $6::boolean then $7 else client_id end
     where id = $1`,
    [
      id,
      shownAs ?? null,
      body.displayName !== undefined,
      body.displayName ?? null,
      body.hidden ?? (shownAs ? hidden : null),
      clientId !== undefined,
      clientId ?? null,
    ],
  );
  return Response.json({ ok: true }, { headers: { "cache-control": "private, no-store" } });
}
