import { requireIdentity } from "../../../../cursor/identity";
import { ready } from "@/lib/queries";
import { getRefreshState, runRefresh } from "@/lib/refresh";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const NO_STORE = { headers: { "cache-control": "private, no-store" } };

export async function GET(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  await ready();
  return Response.json(await getRefreshState(), NO_STORE);
}

/** Updates only the sources that are due, so repeat calls cost nothing. */
export async function POST(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  await ready();
  const { started } = await runRefresh();
  return Response.json({ started }, NO_STORE);
}
