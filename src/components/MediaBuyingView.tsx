"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Item = {
  id: string;
  kind: string;
  title: string;
  detail: string | null;
  status: string;
  client_slug: string | null;
};

function statusLabel(status: string) {
  if (status === "in_progress") return "In progress";
  if (status === "done") return "Done";
  if (status === "next") return "Next";
  return "Open";
}

export function MediaBuyingView({
  actNow,
  items,
}: {
  actNow: { slug: string; name: string; reason: string; href: string }[];
  items: Item[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("next");

  async function addItem() {
    if (!title.trim()) return;
    await fetch("/api/media-items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind, title, status: kind === "launch" ? "next" : "open" }),
    });
    setTitle("");
    router.refresh();
  }

  async function setStatus(id: string, status: string) {
    await fetch(`/api/media-items/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    });
    router.refresh();
  }

  async function remove(id: string) {
    await fetch(`/api/media-items/${id}`, { method: "DELETE" });
    router.refresh();
  }

  const groups = [
    { key: "next", title: "What's next" },
    { key: "launch", title: "Launches" },
    { key: "decision", title: "Open decisions" },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Media buying</h1>
          <p className="sub">Act-now candidates from the latest complete windows, plus the team checklist.</p>
        </div>
      </div>

      <section className="section">
        <h2>Act now</h2>
        <div className="plain-list">
          {actNow.length === 0 ? <div className="plain-row">No act-now candidates in the current windows.</div> : null}
          {actNow.map((item) => (
            <div className="plain-row" key={item.slug + item.reason}>
              <div>
                <strong>{item.name}</strong>
                <div className="note">{item.reason}</div>
              </div>
              <Link href={item.href}>Open report</Link>
            </div>
          ))}
        </div>
      </section>

      <div className="form-row" style={{ marginTop: 18 }}>
        <select className="select" value={kind} onChange={(event) => setKind(event.target.value)}>
          <option value="next">What&apos;s next</option>
          <option value="launch">Launch</option>
          <option value="decision">Decision</option>
        </select>
        <input className="input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Add an item" />
        <button className="btn primary" onClick={addItem}>Add</button>
      </div>

      {groups.map((group) => (
        <section className="section" key={group.key}>
          <h2>{group.title}</h2>
          <div className="plain-list">
            {items.filter((item) => item.kind === group.key).map((item) => (
              <div className="plain-row" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <div className="note">{item.detail || statusLabel(item.status)}</div>
                  {item.client_slug ? <Link href={`/c/${item.client_slug}`}>Client report</Link> : null}
                </div>
                <div className="form-row">
                  {group.key === "launch" ? (
                    <>
                      <button className="btn" onClick={() => setStatus(item.id, "in_progress")}>In progress</button>
                      <button className="btn" onClick={() => setStatus(item.id, "next")}>Next</button>
                    </>
                  ) : (
                    <button className="btn" onClick={() => setStatus(item.id, item.status === "done" ? "open" : "done")}>
                      {item.status === "done" ? "Reopen" : "Mark done"}
                    </button>
                  )}
                  <button className="btn" onClick={() => remove(item.id)}>Remove</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
