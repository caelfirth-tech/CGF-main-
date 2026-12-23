import Link from "next/link";
import { notFound } from "next/navigation";
import { PageFrame } from "@/components/PageFrame";
import { money } from "@/lib/format";
import { lifecycleLabel } from "@/lib/lifecycle";
import { plainText } from "@/lib/names";
import { getClientWorkspace } from "@/lib/os-data";

export const dynamic = "force-dynamic";

export default async function ClientWorkspacePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getClientWorkspace(slug);
  if (!data) notFound();
  const { client, hub, notes } = data;
  return (
    <PageFrame path="/clients">
      <div className="page-head">
        <div>
          <h1>{client.name}</h1>
          <p className="sub">{lifecycleLabel(client.lifecycle)} · {client.stage} · {client.status ?? "No status"}</p>
        </div>
        <Link className="btn" href={`/c/${client.slug}`}>Ad report</Link>
      </div>
      <div className="kpi-row">
        <div className="kpi"><span className="kicker">Paid</span><b>{client.paid == null ? "—" : money(client.paid, "CAD")}</b></div>
        <div className="kpi"><span className="kicker">Owed</span><b>{client.owed == null ? "Not available" : money(client.owed, "CAD")}</b></div>
        <div className="kpi"><span className="kicker">Billing</span><b>{client.billingStatus ?? "—"}</b></div>
        <div className="kpi"><span className="kicker">Renewal</span><b>{client.renewalDate ?? "—"}</b></div>
      </div>
      <section className="section">
        <h2>Notion context</h2>
        <p className="note">{hub?.trade ? plainText(hub.trade) : "Trade not set"} · {hub?.offer ? plainText(hub.offer) : "Offer not set"}</p>
        <p className="note">{hub?.service_area ? plainText(hub.service_area) : "Service area not set"}</p>
        <p className="note checkin-notes">{hub?.checkin_notes ? plainText(hub.checkin_notes) : "No check-in notes yet."}</p>
        <div className="right-actions" style={{ marginTop: 10 }}>
          {hub?.notion_url ? <a href={hub.notion_url} target="_blank" rel="noreferrer">Notion</a> : null}
          {hub?.stat_sheet_url ? <a href={hub.stat_sheet_url} target="_blank" rel="noreferrer">Stat Sheet</a> : null}
          {hub?.drive_url ? <a href={hub.drive_url} target="_blank" rel="noreferrer">Drive</a> : null}
        </div>
      </section>
      <section className="section">
        <h2>Upsell</h2>
        <p className="note">{client.upsell ?? "No upsell signal from the current status."}</p>
      </section>
      <section className="section">
        <h2>App notes</h2>
        {notes.length === 0 ? <p className="note">No notes stored in the app yet.</p> : notes.map((note) => (
          <div className="plain-row" key={note.id}>{note.body}</div>
        ))}
      </section>
    </PageFrame>
  );
}
