import { PageFrame } from "@/components/PageFrame";
import { getClientCashRows } from "@/lib/os-data";
import { sourceConnected } from "@/lib/sources";
import { sql } from "@/lib/db";
import { ready } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function CsmPage() {
  const clients = await getClientCashRows();
  await ready();
  const slack = await sql<{ id: string; text: string | null }>("select id, text from slack_posts order by posted_at desc nulls last limit 10");
  return (
    <PageFrame path="/csm">
      <div className="page-head">
        <div>
          <h1>CSM</h1>
          <p className="sub">Client ownership and standup notes. Slack is read-only.</p>
        </div>
      </div>
      {!sourceConnected("slack") ? <div className="banner">Slack is not connected.</div> : null}
      <div className="table-scroll">
      <table>
        <thead>
          <tr><th>Client</th><th>CSM</th><th>Status</th><th>DEFCON</th></tr>
        </thead>
        <tbody>
          {clients.map((client) => (
            <tr key={client.slug}>
              <td>{client.name}</td>
              <td>{client.csmName || "—"}</td>
              <td>{client.status ?? client.lifecycle}</td>
              <td>{client.defcon ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <section className="section">
        <h2>Standup</h2>
        {slack.length === 0 ? <p className="note">No Slack posts loaded.</p> : slack.map((post) => (
          <div className="plain-row" key={post.id}>{post.text}</div>
        ))}
      </section>
    </PageFrame>
  );
}
