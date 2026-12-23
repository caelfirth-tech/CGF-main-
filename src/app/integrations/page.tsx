import { PageFrame } from "@/components/PageFrame";
import { stamp } from "@/lib/format";
import { getSourceHealth } from "@/lib/os-data";

const STATUS: Record<string, { label: string; tone: string }> = {
  ok: { label: "Connected", tone: "good" },
  issues: { label: "Partly working", tone: "warn" },
  partial: { label: "Still loading", tone: "warn" },
  refreshing: { label: "Updating", tone: "warn" },
  error: { label: "Error", tone: "bad" },
  not_connected: { label: "Not connected", tone: "" },
};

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
              {source.lastSuccessAt ? <div className="note">Last updated {stamp(source.lastSuccessAt)}</div> : null}
            </div>
            <span className={`pill ${STATUS[source.status]?.tone ?? ""}`}>{STATUS[source.status]?.label ?? "Waiting"}</span>
          </div>
        ))}
      </div>
    </PageFrame>
  );
}
