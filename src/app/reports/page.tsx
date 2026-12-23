import { AppShell } from "@/components/AppShell";
import { ReportsView } from "@/components/ReportsView";
import { getAgencyBlocks, getQuickView, getReportsPayload } from "@/lib/queries";
import { getSession } from "@/lib/roles";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string }>;
}) {
  const params = await searchParams;
  const viewer = await getSession();
  const payload = await getReportsPayload();
  const agency = await getAgencyBlocks();
  const slug = params.client && /^[a-z0-9-]+$/.test(params.client) ? params.client : null;
  const quick = slug ? await getQuickView(slug) : null;
  return (
    <AppShell viewer={viewer} path="/reports">
      <ReportsView payload={payload} agency={agency} quick={quick} />
    </AppShell>
  );
}
