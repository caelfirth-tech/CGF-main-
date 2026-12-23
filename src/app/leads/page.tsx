import { PageFrame } from "@/components/PageFrame";
import { getLeadBoard } from "@/lib/board";
import { cplLabel } from "@/lib/format";
import { sourceConnected } from "@/lib/sources";

export const dynamic = "force-dynamic";

const STAGES = ["New", "Attempted", "Answered", "Booked", "Pending", "Won", "Lost"] as const;

export default async function LeadsPage() {
  const board = await getLeadBoard();
  return (
    <PageFrame path="/leads">
      <div className="page-head">
        <div>
          <h1>Leads</h1>
          <p className="sub">Meta leads and CPL against each client’s target. Tracker stages appear only after tracker rows are loaded.</p>
        </div>
      </div>
      {!sourceConnected("meta") ? <div className="banner">Meta is not connected.</div> : null}
      {!board.trackerLoaded ? (
        <div className="banner">Lead tracker stages are not loaded. Google Stat Sheets are not connected, and no tracker rows have been ingested.</div>
      ) : null}
      {board.highlevelCount === 0 ? (
        <div className="banner">{board.highlevelMessage ?? "No HighLevel client appointments are loaded."}</div>
      ) : null}
      <LeadGroup title="Active and onboarding" rows={board.active} showTracker={board.trackerLoaded} />
      <LeadGroup title="Paused and churned" rows={board.inactive} showTracker={board.trackerLoaded} />
    </PageFrame>
  );
}

function LeadGroup({
  title,
  rows,
  showTracker,
}: {
  title: string;
  rows: Awaited<ReturnType<typeof getLeadBoard>>["active"];
  showTracker: boolean;
}) {
  return (
    <section className="section">
      <h2>{title}</h2>
      {rows.length === 0 ? <p className="note">No clients in this group have a matched ad account.</p> : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Client</th>
                <th>7-day leads</th>
                <th>30-day leads</th>
                <th>Form</th>
                <th>Website</th>
                <th>7-day CPL</th>
                <th>Target</th>
                {showTracker ? STAGES.map((stage) => <th key={stage}>{stage}</th>) : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.slug}>
                  <td>{row.name}</td>
                  <td>{row.leads7}</td>
                  <td>{row.leads30}</td>
                  <td>{row.form30}</td>
                  <td>{row.website30}</td>
                  <td className={`cpl ${row.health}`}>{cplLabel(row.spend7, row.leads7, row.currency)}</td>
                  <td>{row.target}</td>
                  {showTracker ? STAGES.map((stage) => <td key={stage}>{row.funnel[stage] ?? 0}</td>) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
