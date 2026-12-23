import { requireIdentity } from "../../../../cursor/identity";
import { syncMeta } from "@/lib/meta-sync";
import { syncNotionLive } from "@/lib/store";
import { ready } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  await ready();
  const meta = process.env.META_ACCESS_TOKEN?.trim()
    ? await syncMeta("manual")
    : { ok: false, source: "meta" as const, message: "Meta is not connected.", accountsSynced: 0 };
  let notionMessage = "";
  if (process.env.NOTION_TOKEN?.trim()) {
    try {
      const notion = await syncNotionLive();
      notionMessage = notion.message;
    } catch (error) {
      notionMessage = error instanceof Error ? error.message : "Notion sync failed";
    }
  }
  const message = [meta.message, notionMessage].filter(Boolean).join(" ");
  return Response.json(
    { ...meta, message },
    {
      status: meta.ok || Boolean(notionMessage) ? 200 : 409,
      headers: { "cache-control": "private, no-store" },
    },
  );
}
