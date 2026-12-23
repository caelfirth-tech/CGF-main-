import { PageFrame } from "@/components/PageFrame";
import { getSourceHealth } from "@/lib/os-data";

export const dynamic = "force-dynamic";

export default async function IntegrationsPage() {
  const sources = await getSourceHealth();
  return (
    <PageFrame path="/integrations">
      <div className="page-head">
        <div>
          <h1>Integrations</h1>
          <p className="sub">A source stays not connected until its secret is saved. Missing sources never invent numbers.</p>
        </div>
      </div>
      <div className="plain-list">
        {sources.map((source) => (
          <div className="plain-row" key={source.id}>
            <div>
              <strong>{source.label}</strong>
              <div className="note">{source.message}</div>
            </div>
            <span className={`pill ${source.connected ? "good" : ""}`}>{source.connected ? source.status : "Not connected"}</span>
          </div>
        ))}
      </div>
    </PageFrame>
  );
}
