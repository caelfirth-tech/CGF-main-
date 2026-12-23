import { requireIdentity } from "../../../../cursor/identity";
import { ready } from "@/lib/queries";
import { runRefresh } from "@/lib/refresh";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  await ready();
  const { started, results } = await runRefresh(["notion", "meta"]);
  const outcomes = Object.values(results);
  const ok = outcomes.length > 0 && outcomes.every((result) => result.status !== "error");
  const message = !started
    ? "An update is already running."
    : outcomes.length === 0
      ? "Meta and Notion are not connected."
      : outcomes.map((result) => result.message).join(" ");
  return Response.json({ ok, message }, { status: ok ? 200 : 409, headers: { "cache-control": "private, no-store" } });
}
