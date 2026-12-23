import Link from "next/link";
import { PageFrame } from "@/components/PageFrame";
import { money } from "@/lib/format";
import { lifecycleLabel } from "@/lib/lifecycle";
import { getOverview } from "@/lib/os-data";
import { getSession } from "@/lib/roles";

export const dynamic = "force-dynamic";

const NOT_LOADED = "The client list has not loaded from Notion yet.";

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
  const loaded = overview.clients.length > 0;
  return (
    <PageFrame path="/">
      <div className="page-head">
        <div>
          <h1>Today</h1>
          <p className="sub">What needs a CSM today. Company money stays on the executive page.</p>
        </div>
      </div>

      <div className="kpi-row">
        <div className="kpi"><span className="kicker">Needs attention</span><b>{overview.attention.length}</b></div>
        <div className="kpi"><span className="kicker">Waiting on a reply</span><b>{overview.waiting.length}</b></div>
        <div className="kpi"><span className="kicker">Renewals in 60 days</span><b>{overview.renewals.length}</b></div>
        <div className="kpi"><span className="kicker">Active clients</span><b>{overview.active}</b></div>
      </div>

      <div className="home-grid">
        <section className="card">
          <h2>Needs attention today</h2>
          {overview.attention.length === 0 ? <p className="note">{loaded ? "No DEFCON 1, billing-due, or paused clients." : NOT_LOADED}</p> : null}
          <div className="plain-list">
            {overview.attention.map((item) => (
              <div className="plain-row" key={item.slug}>
                <div className="attention-name">
                  <span className={`health-dot ${item.health}`} aria-hidden="true" />
                  <div>
                    <strong>{item.name}</strong>
                    <div className="note">{item.reason}</div>
                  </div>
                </div>
                <Link href={`/clients/${item.slug}`}>Open</Link>
              </div>
            ))}
          </div>
        </section>

        <div className="stack">
        <section className="card">
          <h2>Waiting on a reply</h2>
          {overview.waiting.length === 0 ? <p className="note">No WhatsApp threads are marked waiting on us.</p> : null}
          <div className="plain-list">
            {overview.waiting.map((thread) => (
              <div className="plain-row" key={thread.id}>
                <div>
                  <strong>{thread.name}</strong>
                  <div className="note">{thread.last_message ?? "No message loaded"}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <h2>Renewals coming up</h2>
          {overview.renewals.length === 0 ? <p className="note">{loaded ? "No Client HUB renewal dates in the next 60 days." : NOT_LOADED}</p> : null}
          <div className="plain-list">
            {overview.renewals.map((client) => (
              <div className="plain-row" key={client.slug}>
                <div>
                  <strong>{client.name}</strong>
                  <div className="note">{client.renewalDate} · {client.days} days</div>
                </div>
                <Link href={`/clients/${client.slug}`}>Open</Link>
              </div>
            ))}
          </div>
        </section>
        </div>
      </div>

      <section className="section">
        <h2>Clients</h2>
        {loaded ? null : <p className="note">{NOT_LOADED}</p>}
        <div className="table-scroll" hidden={!loaded}>
        <table>
          <thead>
            <tr>
              <th>Client</th>
              <th>Status</th>
              <th>Health</th>
              <th>Paid</th>
              <th>Owed</th>
              <th>Renewal</th>
              <th>Upsell</th>
            </tr>
          </thead>
          <tbody>
            {overview.clients.map((client) => (
              <tr key={client.slug}>
                <td><Link href={`/clients/${client.slug}`}>{client.name}</Link></td>
                <td><span className="pill">{lifecycleLabel(client.lifecycle)}</span></td>
                <td>
                  <span className="health-label">
                    <span className={`health-dot ${client.health}`} />
                    {client.health === "good" ? "Healthy" : client.health === "warn" ? "Watch" : client.health === "bad" ? "At risk" : "No signal"}
                  </span>
                </td>
                <td>{client.paid == null ? "—" : money(client.paid, "CAD")}</td>
                <td>{client.owed == null ? (client.billingStatus === "Due" ? "Due" : "Not available") : money(client.owed, "CAD")}</td>
                <td>{client.renewalDate ?? "—"}</td>
                <td>{client.upsell ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </section>
    </PageFrame>
  );
}
