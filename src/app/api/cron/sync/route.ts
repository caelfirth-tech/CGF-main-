import { cronAuthorized } from "@/lib/secrets";
import { syncMeta } from "@/lib/meta-sync";
import { syncNotionLive } from "@/lib/store";
import { ready } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAuthorized(request)) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: { "cache-control": "private, no-store" } });
  }
  await ready();
  const meta = await syncMeta("cron");
  let notion: { ok: boolean; message: string } | null = null;
  if (process.env.NOTION_TOKEN?.trim()) {
    try {
      notion = await syncNotionLive();
    } catch (error) {
      notion = { ok: false, message: error instanceof Error ? error.message : "Notion sync failed" };
    }
  }
  return Response.json(
    { meta, notion },
    {
      status: meta.ok ? 200 : 500,
      headers: { "cache-control": "private, no-store" },
    },
  );
}
