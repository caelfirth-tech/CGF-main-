import Link from "next/link";
import { PageFrame } from "@/components/PageFrame";
import { getOverview } from "@/lib/os-data";
import { getSession } from "@/lib/roles";
import { lifecycleLabel } from "@/lib/lifecycle";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const session = await getSession();
  if (!session) {
    return (
      <PageFrame path="/">
        <h1>Sign in required</h1>
      </PageFrame>
    );
  }
  const overview = await getOverview(session);
  return (
    <PageFrame path="/">
      <div className="page-head">
        <div>
          <h1>Overview</h1>
          <p className="sub">Client status from Notion Client HUB. Company money stays on the executive page.</p>
        </div>
      </div>
      <div className="kpi-row">
        <div className="kpi"><span className="kicker">Active clients</span><b>{overview.active}</b></div>
        <div className="kpi"><span className="kicker">Onboarding</span><b>{overview.onboarding}</b></div>
        <div className="kpi"><span className="kicker">Paused</span><b>{overview.paused}</b></div>
        <div className="kpi"><span className="kicker">Watchlist</span><b>{overview.watch}</b></div>
      </div>
      <section className="section">
        <h2>Clients</h2>
        <div className="plain-list">
          {overview.clients.map((client) => (
            <div className="plain-row" key={client.slug}>
              <div>
                <strong>{client.name}</strong>
                <div className="note">{lifecycleLabel(client.lifecycle)} · {client.stage}</div>
              </div>
              <Link href={`/clients/${client.slug}`}>Open</Link>
            </div>
          ))}
        </div>
      </section>
      <section className="section">
        <h2>Sources</h2>
        <div className="plain-list">
          {overview.sources.map((source) => (
            <div className="plain-row" key={source.id}>
              <strong>{source.label}</strong>
              <span className="note">{source.connected ? source.status : "Not connected"}</span>
            </div>
          ))}
        </div>
      </section>
    </PageFrame>
  );
}
