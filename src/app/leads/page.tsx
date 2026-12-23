import { PageFrame } from "@/components/PageFrame";
import { getReportsPayload } from "@/lib/queries";
import { sourceConnected } from "@/lib/sources";

export const dynamic = "force-dynamic";

export default async function LeadsPage() {
  const reports = await getReportsPayload();
  const cards = [...reports.cards, ...reports.onboarding, ...reports.paused];
  return (
    <PageFrame path="/leads">
      <div className="page-head">
        <div>
          <h1>Leads</h1>
          <p className="sub">Meta leads from the ad report. Tracker and HighLevel leads appear only when those sources are connected.</p>
        </div>
      </div>
      {!sourceConnected("meta") ? <div className="banner">Meta is not connected.</div> : null}
      {!sourceConnected("sheets") ? <div className="banner">Stat Sheet trackers are not connected.</div> : null}
      {!sourceConnected("highlevel") ? <div className="banner">HighLevel is not connected.</div> : null}
      <table>
        <thead>
          <tr><th>Client</th><th>7-day leads</th><th>30-day leads</th><th>7-day CPL</th></tr>
        </thead>
        <tbody>
          {cards.map((card) => (
            <tr key={card.client.slug}>
              <td>{card.client.name}</td>
              <td>{card.windows["7d"].leads}</td>
              <td>{card.windows["30d"].leads}</td>
              <td className={`cpl ${card.health}`}>{card.windows["7d"].cpl == null ? "—" : card.windows["7d"].cpl.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </PageFrame>
  );
}
