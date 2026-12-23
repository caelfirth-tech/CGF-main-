"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cplLabel, money } from "@/lib/format";
import { lifecycleLabel } from "@/lib/lifecycle";

type QuickPayload = {
  client: {
    slug: string;
    name: string;
    lifecycle: string;
    stage: string;
    liveLabel: string;
    paid: number | null;
    owed: string;
    renewalDate: string | null;
    upsell: string;
    score: number;
    health: string;
    drivers: { label: string; tone: string }[];
    nextAction: string;
  };
  currency: string;
  windows: { label: string; spend: number; leads: number; cpl: number | null }[];
  health: string;
  tasks: { id: string; title: string; status: string | null }[];
  whatsapp: { lastMessage: string | null; waiting: boolean } | null;
  meetings: { id: string; title: string | null; startedAt: string | null; summary: string | null }[];
  brief: string[];
};

export function QuickView({ slug, onClose }: { slug: string; onClose: () => void }) {
  const [data, setData] = useState<QuickPayload | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stopped = false;
    setData(null);
    setError("");
    fetch(`/api/clients/${slug}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Quick view could not be loaded.");
        return (await response.json()) as QuickPayload;
      })
      .then((payload) => {
        if (!stopped) setData(payload);
      })
      .catch((reason: unknown) => {
        if (!stopped) setError(reason instanceof Error ? reason.message : "Quick view could not be loaded.");
      });
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      stopped = true;
      window.removeEventListener("keydown", onKey);
    };
  }, [slug, onClose]);

  return (
    <>
      <button className="drawer-backdrop" aria-label="Close quick view" onClick={onClose} />
      <aside className="drawer drawer-wide" aria-label="Client quick view">
        <div className="page-head">
          <div>
            <h2>{data?.client.name ?? "Client"}</h2>
            <p className="meta">{data ? `${lifecycleLabel(data.client.lifecycle)} · ${data.client.stage}` : "Loading"}</p>
          </div>
          <button className="btn ghost" onClick={onClose}>Close</button>
        </div>
        {error ? <p className="note">{error}</p> : null}
        {!data && !error ? <p className="note">Loading this client.</p> : null}
        {data ? (
          <>
            <div className="kpi-row quick-kpis">
              <div className="kpi"><span className="kicker">Health</span><b>{data.client.score}</b><span className="note">{data.client.liveLabel}</span></div>
              <div className="kpi"><span className="kicker">Paid</span><b>{data.client.paid == null ? "—" : money(data.client.paid, "CAD")}</b></div>
              <div className="kpi"><span className="kicker">Owed</span><b className="kpi-text">{data.client.owed}</b></div>
              <div className="kpi"><span className="kicker">Renewal</span><b className="kpi-text">{data.client.renewalDate ?? "—"}</b></div>
            </div>
            <p className="note">Next action: {data.client.nextAction}. Upsell: {data.client.upsell}.</p>
            <div className="driver-row">
              {data.client.drivers.map((driver) => (
                <span key={driver.label} className={`pill ${driver.tone}`}>{driver.label}</span>
              ))}
            </div>
            <section className="section">
              <h2>Call prep</h2>
              {data.brief.map((line) => <p className="note" key={line}>{line}</p>)}
            </section>
            <section className="section">
              <h2>Ads and leads</h2>
              {data.windows.length === 0 ? <p className="note">No matched ad account for this client.</p> : (
                <table>
                  <thead><tr><th>Window</th><th>Spend</th><th>Leads</th><th>CPL</th></tr></thead>
                  <tbody>
                    {data.windows.map((window) => (
                      <tr key={window.label}>
                        <td>{window.label}</td>
                        <td>{money(window.spend, data.currency)}</td>
                        <td>{window.leads}</td>
                        <td className={`cpl ${window.label === "7 days" ? data.health : ""}`}>{cplLabel(window.spend, window.leads, data.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <section className="section">
              <h2>WhatsApp</h2>
              <p className="note">{data.whatsapp?.lastMessage ?? "No WhatsApp thread matched to this client."}</p>
              {data.whatsapp?.waiting ? <span className="pill warn">Waiting on a reply</span> : null}
            </section>
            <section className="section">
              <h2>Tasks</h2>
              {data.tasks.length === 0 ? <p className="note">No Notion tasks matched to this client.</p> : data.tasks.map((task) => (
                <div className="plain-row" key={task.id}><strong>{task.title}</strong><span className="note">{task.status ?? "No status"}</span></div>
              ))}
            </section>
            <section className="section">
              <h2>Meetings</h2>
              {data.meetings.length === 0 ? <p className="note">No Fathom call matched to this client.</p> : data.meetings.map((meeting) => (
                <div className="plain-row" key={meeting.id}>
                  <div>
                    <strong>{meeting.title ?? "Meeting"}</strong>
                    <div className="note">{meeting.summary ?? "No notes loaded"}</div>
                  </div>
                </div>
              ))}
            </section>
            <div className="card-actions">
              <Link className="btn" href={`/clients/${data.client.slug}`}>Open workspace</Link>
              <Link className="btn" href={`/c/${data.client.slug}`}>Ad report</Link>
            </div>
          </>
        ) : null}
      </aside>
    </>
  );
}
