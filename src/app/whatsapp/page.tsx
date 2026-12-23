import { PageFrame } from "@/components/PageFrame";
import { getWhatsApp } from "@/lib/os-data";
import { sourceConnected } from "@/lib/sources";

export const dynamic = "force-dynamic";

export default async function WhatsAppPage() {
  const threads = await getWhatsApp();
  return (
    <PageFrame path="/whatsapp">
      <div className="page-head">
        <div>
          <h1>WhatsApp</h1>
          <p className="sub">Read-only client groups from 2Chat.</p>
        </div>
      </div>
      {!sourceConnected("whatsapp") ? <div className="banner">WhatsApp is not connected.</div> : null}
      <div className="plain-list">
        {threads.map((thread) => (
          <div className="plain-row" key={thread.id}>
            <div>
              <strong>{thread.name}</strong>
              <div className="note">{thread.last_message ?? "No message loaded"}</div>
            </div>
            {thread.waiting_on_us ? <span className="pill warn">Waiting on a reply</span> : null}
          </div>
        ))}
      </div>
    </PageFrame>
  );
}
