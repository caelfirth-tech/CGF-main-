import { PageFrame } from "@/components/PageFrame";
import { getReportsPayload } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function TrendsPage() {
  const reports = await getReportsPayload();
  return (
    <PageFrame path="/trends">
      <div className="page-head">
        <div>
          <h1>Trends</h1>
          <p className="sub">7-day CPL against the prior window, using complete Meta days only.</p>
        </div>
      </div>
      <div className="table-scroll">
      <table>
        <thead>
          <tr><th>Client</th><th>7-day spend</th><th>7-day leads</th><th>7-day CPL</th><th>30-day CPL</th></tr>
        </thead>
        <tbody>
          {reports.cards.map((card) => (
            <tr key={card.client.slug}>
              <td>{card.client.name}</td>
              <td>{card.windows["7d"].spend.toFixed(0)}</td>
              <td>{card.windows["7d"].leads}</td>
              <td className={`cpl ${card.health}`}>{card.windows["7d"].cpl == null ? "—" : card.windows["7d"].cpl.toFixed(2)}</td>
              <td>{card.windows["30d"].cpl == null ? "—" : card.windows["30d"].cpl.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </PageFrame>
  );
}
