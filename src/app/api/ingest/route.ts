import { ingestAuthorized } from "@/lib/secrets";
import { ingestPayload } from "@/lib/store";
import { ready } from "@/lib/queries";

export const dynamic = "force-dynamic";

const MAX_BYTES = 2_000_000;

export async function POST(request: Request) {
  if (!ingestAuthorized(request)) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: { "cache-control": "private, no-store" } });
  }
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BYTES) {
    return Response.json({ error: "payload too large" }, { status: 413, headers: { "cache-control": "private, no-store" } });
  }
  await ready();
  const payload = (await request.json()) as {
    notionClientHub?: unknown;
    notionAdCheckins?: unknown;
    metaAccounts?: unknown;
  };
  const result = await ingestPayload(payload);
  return Response.json(
    { ok: true, ...result },
    { headers: { "cache-control": "private, no-store" } },
  );
}
