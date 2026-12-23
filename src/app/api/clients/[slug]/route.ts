import { requireIdentity } from "../../../../../cursor/identity";
import { getClientQuick } from "@/lib/board";
import { sql } from "@/lib/db";
import { ready } from "@/lib/queries";

export const dynamic = "force-dynamic";

const STAGES = new Set(["Kick Off", "First Term", "Renewed", "Paused", "Churned", "Unmatched"]);

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const { slug } = await context.params;
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return Response.json({ error: "invalid client" }, { status: 400 });
  }
  const quick = await getClientQuick(slug);
  if (!quick) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(quick, { headers: { "cache-control": "private, no-store" } });
}

export async function PATCH(request: Request, context: { params: Promise<{ slug: string }> }) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const { slug } = await context.params;
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return Response.json({ error: "invalid client" }, { status: 400 });
  }
  const body = (await request.json()) as {
    stage?: string;
    cplTargetLow?: number;
    cplTargetHigh?: number;
  };
  await ready();
  const current = await sql<{ id: string }>("select id from clients where slug = $1", [slug]);
  if (!current[0]) return Response.json({ error: "not found" }, { status: 404 });

  if (body.stage && !STAGES.has(body.stage)) {
    return Response.json({ error: "invalid stage" }, { status: 400 });
  }
  const low = body.cplTargetLow;
  const high = body.cplTargetHigh;
  if (low != null && (!Number.isFinite(low) || low < 0 || low > 10000)) {
    return Response.json({ error: "invalid target" }, { status: 400 });
  }
  if (high != null && (!Number.isFinite(high) || high < 0 || high > 10000)) {
    return Response.json({ error: "invalid target" }, { status: 400 });
  }

  await sql(
    `update clients set
       stage = coalesce($2, stage),
       cpl_target_low = coalesce($3, cpl_target_low),
       cpl_target_high = coalesce($4, cpl_target_high),
       amber_cpl = case
         when $4 is null then amber_cpl
         when $4 = 70 then 85
         else round($4 * 85.0 / 70.0)
       end
     where slug = $1`,
    [slug, body.stage ?? null, low ?? null, high ?? null],
  );
  return Response.json({ ok: true }, { headers: { "cache-control": "private, no-store" } });
}
