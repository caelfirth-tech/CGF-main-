import { requireIdentity } from "../../../../cursor/identity";
import { syncMeta } from "@/lib/meta-sync";
import { ready } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  await ready();
  const result = await syncMeta("manual");
  return Response.json(result, {
    status: result.ok ? 200 : 409,
    headers: { "cache-control": "private, no-store" },
  });
}
