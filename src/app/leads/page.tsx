import { PageFrame } from "@/components/PageFrame";
import { getLeadBoard } from "@/lib/board";
import { cplLabel, money } from "@/lib/format";
import { sourceConnected } from "@/lib/sources";

export const dynamic = "force-dynamic";

const STAGES = ["New", "Attempted", "Answered", "Booked", "Pending", "Won", "Lost"] as const;

export default async function LeadsPage() {
  const board = await getLeadBoard();
  const active = board.active;
  const metaLeads = active.reduce((sum, row) => sum + row.leads7, 0);
  const formLeads = active.reduce((sum, row) => sum + row.form7, 0);
  const websiteLeads = active.reduce((sum, row) => sum + row.website7, 0);
  const spend = active.reduce((sum, row) => sum + row.spend7, 0);
  const currencies = [...new Set(active.map((row) => row.currency))];
  const cpl = metaLeads > 0 && currencies.length === 1 ? money(spend / metaLeads, currencies[0], 2) : metaLeads > 0 ? "Mixed currencies" : "—";

  return (
    <PageFrame path="/leads">
      <div className="page-head">
        <div>
          <h1>Leads</h1>
          <p className="sub">Portfolio totals cover active and onboarding clients for the last 7 complete days. Each client has its own funnel.</p>
        </div>
      </div>
      {!sourceConnected("meta") ? <div className="banner">Meta is not connected.</div> : null}
      <div className="kpi-row">
        <div className="kpi"><span className="kicker">Meta leads</span><b>{metaLeads}</b><span className="note">Form and website, last 7 days</span></div>
        <div className="kpi"><span className="kicker">Form leads</span><b>{formLeads}</b></div>
        <div className="kpi"><span className="kicker">Website leads</span><b>{websiteLeads}</b></div>
        <div className="kpi"><span className="kicker">CPL</span><b className="kpi-text">{cpl}</b></div>
      </div>
      {!board.trackerLoaded ? (
        <div className="banner">Lead tracker stages are not loaded. Google Stat Sheets are not connected, and no tracker rows have been ingested.</div>
      ) : null}
      {board.highlevelCount === 0 ? (
        <div className="banner">{board.highlevelMessage ?? "No HighLevel client appointments are loaded."}</div>
      ) : null}
      <section className="section">
        <h2>Active client funnels</h2>
        {active.length === 0 ? <p className="note">No active client has a matched ad account, so there is no funnel to draw.</p> : (
          <div className="funnel-grid">
            {active.map((row) => <FunnelCard key={row.slug} row={row} showTracker={board.trackerLoaded && row.trackerCount > 0} />)}
          </div>
        )}
      </section>
      <section className="section">
        <h2>Recent Meta leads</h2>
        {board.recentLeads.length === 0 ? (
          <p className="note">{board.leadMessage ?? "No individual Meta leads are stored yet. The next sync reads lead records when the Meta token allows it. Contact details are not shown."}</p>
        ) : (
          <div className="lead-feed">
            {board.recentLeads.map((lead) => (
              <article className="lead-row" key={lead.id}>
                <b>{lead.clientName ?? "Unmatched client"}</b>
                <span>{lead.createdTime.replace("T", " ").slice(0, 16)} UTC</span>
                <span>{lead.campaignName ?? "Campaign not named"}</span>
                <span>{lead.adName ?? "Ad not named"}</span>
                <span>{lead.formName ?? "Form not named"}</span>
              </article>
            ))}
          </div>
        )}
      </section>
      {board.inactive.length > 0 ? (
        <section className="section">
          <h2>Paused and churned</h2>
          <div className="funnel-grid">
            {board.inactive.map((row) => <FunnelCard key={row.slug} row={row} showTracker={board.trackerLoaded && row.trackerCount > 0} />)}
          </div>
        </section>
      ) : null}
    </PageFrame>
  );
}

function FunnelCard({
  row,
  showTracker,
}: {
  row: Awaited<ReturnType<typeof getLeadBoard>>["active"][number];
  showTracker: boolean;
}) {
  const steps = [
    { label: "Meta leads", value: row.leads7 },
    { label: "Form", value: row.form7 },
    { label: "Website", value: row.website7 },
  ];
  const max = Math.max(1, ...steps.map((step) => step.value));
  return (
    <article className={`funnel-card ${row.health}`}>
      <div className="card-top">
        <div>
          <h2>{row.name}</h2>
          <div className="meta">Target {money(row.target, row.currency)} · 30-day leads {row.leads30}</div>
        </div>
        <div className={`cpl ${row.health}`}>{cplLabel(row.spend7, row.leads7, row.currency)}</div>
      </div>
      <div className="funnel">
        {steps.map((step) => (
          <div className="funnel-step" key={step.label}>
            <span>{step.label}</span>
            <i><span style={{ width: `${step.value === 0 ? 0 : Math.max(8, (step.value / max) * 100)}%` }} /></i>
            <b>{step.value}</b>
          </div>
        ))}
      </div>
      {row.leads7 === 0 && row.spend7 === 0 ? <p className="note">No Meta spend or leads in the last 7 complete days.</p> : null}
      {showTracker ? (
        <div className="tracker-funnel">
          {STAGES.map((stage) => (
            <span key={stage}>{stage} {row.funnel[stage] ?? 0}</span>
          ))}
        </div>
      ) : null}
    </article>
  );
}
