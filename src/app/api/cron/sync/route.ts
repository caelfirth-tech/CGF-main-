import { cronAuthorized } from "@/lib/secrets";
import { refreshAllSources } from "@/lib/refresh";
import { ready } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAuthorized(request)) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: { "cache-control": "private, no-store" } });
  }
  await ready();
  await refreshAllSources();
  return Response.json({ ok: true }, { headers: { "cache-control": "private, no-store" } });
}
