import { PageFrame } from "@/components/PageFrame";
import { getTasksPage } from "@/lib/os-data";
import { sourceConnected } from "@/lib/sources";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  const data = await getTasksPage();
  return (
    <PageFrame path="/tasks">
      <div className="page-head">
        <div>
          <h1>Tasks</h1>
          <p className="sub">Notion tasks and content flow, plus ClickUp when connected. Read-only.</p>
        </div>
      </div>
      {!sourceConnected("notion") ? <div className="banner">Notion is not connected. Task rows stay empty until the token is added and a refresh runs.</div> : null}
      {!sourceConnected("clickup") ? <div className="banner">ClickUp is not connected.</div> : null}
      <section className="section">
        <h2>Notion tasks</h2>
        <TaskTable rows={data.notion.map((row) => ({ id: row.id, title: row.title, meta: [row.client_name, row.status, row.assignee].filter(Boolean).join(" · "), url: row.url }))} />
      </section>
      <section className="section">
        <h2>Content flow</h2>
        <TaskTable rows={data.flow.map((row) => ({ id: row.id, title: row.title, meta: [row.client_name, row.status, row.priority].filter(Boolean).join(" · "), url: row.url }))} />
      </section>
      <section className="section">
        <h2>ClickUp</h2>
        <TaskTable rows={data.clickup.map((row) => ({ id: row.id, title: row.title, meta: [row.list_name, row.status].filter(Boolean).join(" · "), url: row.url }))} />
      </section>
    </PageFrame>
  );
}

function TaskTable({ rows }: { rows: { id: string; title: string; meta: string; url: string | null }[] }) {
  if (rows.length === 0) return <p className="note">No rows loaded.</p>;
  return (
    <div className="plain-list">
      {rows.map((row) => (
        <div className="plain-row" key={row.id}>
          <div>
            <strong>{row.title}</strong>
            <div className="note">{row.meta || "No status"}</div>
          </div>
          {row.url ? <a href={row.url} target="_blank" rel="noreferrer">Open</a> : null}
        </div>
      ))}
    </div>
  );
}
