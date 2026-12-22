import { timingSafeEqual } from "node:crypto";
import { syncMeta } from "@/lib/meta-sync";
import { ready } from "@/lib/queries";

export const dynamic = "force-dynamic";

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: { "cache-control": "private, no-store" } });
  }
  await ready();
  const result = await syncMeta("cron");
  return Response.json(result, {
    status: result.ok ? 200 : 500,
    headers: { "cache-control": "private, no-store" },
  });
}
