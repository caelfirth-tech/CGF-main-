"use client";

import { useMemo, useState } from "react";
import { SpendLeadsChart } from "@/components/Charts";
import { cplLabel, money } from "@/lib/format";

type Point = {
  key: string;
  spend: number;
  leads: number;
  cpl: number | null;
  priorSpend: number | null;
  priorLeads: number | null;
  priorCpl: number | null;
};

type Block = {
  currency: string;
  windowEnd: string;
  months: Point[];
  weeks: Point[];
  clients: {
    slug: string;
    name: string;
    spend7: number;
    leads7: number;
    cpl7: number | null;
    health: string;
    weeks: { key: string; spend: number; leads: number }[];
  }[];
};

export function TrendsView({ blocks }: { blocks: Block[] }) {
  const [grain, setGrain] = useState<"month" | "week">("month");
  const [currency, setCurrency] = useState(blocks[0]?.currency ?? "CAD");
  const block = blocks.find((item) => item.currency === currency) ?? blocks[0];
  const points = useMemo(() => (grain === "month" ? block?.months ?? [] : block?.weeks ?? []), [block, grain]);
  const chart = useMemo(
    () => points.map((point) => ({ date: point.key, spend: point.spend, leads: point.leads })),
    [points],
  );
  if (!block) return <p className="note">No matched client spend is loaded yet.</p>;
  const latest = points.at(-1);
  return (
    <>
      <div className="head-actions" style={{ marginBottom: 16 }}>
        <div className="switch">
          {blocks.map((item) => (
            <button key={item.currency} className={item.currency === block.currency ? "on" : ""} onClick={() => setCurrency(item.currency)}>
              {item.currency}
            </button>
          ))}
        </div>
        <div className="switch">
          <button className={grain === "month" ? "on" : ""} onClick={() => setGrain("month")}>Month by month</button>
          <button className={grain === "week" ? "on" : ""} onClick={() => setGrain("week")}>Week by week</button>
        </div>
      </div>
      {latest ? (
        <div className="kpi-row">
          <div className="kpi"><span className="kicker">Latest spend</span><b>{money(latest.spend, block.currency)}</b><span className="note">{delta(latest.spend, latest.priorSpend)}</span></div>
          <div className="kpi"><span className="kicker">Latest leads</span><b>{latest.leads}</b><span className="note">{delta(latest.leads, latest.priorLeads)}</span></div>
          <div className="kpi"><span className="kicker">Latest CPL</span><b>{latest.cpl == null ? "—" : money(latest.cpl, block.currency, 2)}</b><span className="note">{latest.priorCpl == null || latest.cpl == null ? "No prior CPL" : delta(latest.cpl, latest.priorCpl)}</span></div>
          <div className="kpi"><span className="kicker">Window end</span><b className="kpi-text">{block.windowEnd}</b><span className="note">{latest && incomplete(grain, latest.key, block.windowEnd) ? (grain === "month" ? "Latest month is incomplete" : "Latest week is incomplete") : "Complete window"}</span></div>
        </div>
      ) : null}
      <div className={`chart-card${points.length === 0 ? " empty" : ""}`} style={{ marginTop: 16 }}>
        <div className="kicker">{block.currency} spend and leads</div>
        {points.length === 0 ? (
          <p className="note">No Meta spend history is loaded for {block.currency} yet, so there is no month or week to compare.</p>
        ) : (
          <SpendLeadsChart data={chart} />
        )}
      </div>
      {points.length === 0 ? null : <div className="table-scroll" style={{ marginTop: 16 }}>
        <table>
          <thead>
            <tr><th>{grain === "month" ? "Month" : "Week"}</th><th>Spend</th><th>Leads</th><th>CPL</th><th>Vs prior</th></tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.key}>
                <td>{point.key}{incomplete(grain, point.key, block.windowEnd) ? " · incomplete" : ""}</td>
                <td>{money(point.spend, block.currency)}</td>
                <td>{point.leads}</td>
                <td>{point.cpl == null ? "—" : money(point.cpl, block.currency, 2)}</td>
                <td>{delta(point.spend, point.priorSpend)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
      <section className="section">
        <h2>Per client</h2>
        {block.clients.length === 0 ? <p className="note">No matched {block.currency} clients are loaded.</p> : (
          <div className="trend-grid">
            {block.clients.map((client) => (
              <article className="trend-card" key={client.slug}>
                <div className="card-top">
                  <h2>{client.name}</h2>
                  <span className={`cpl ${client.health}`}>{cplLabel(client.spend7, client.leads7, block.currency)}</span>
                </div>
                <p className="note">{money(client.spend7, block.currency)} · {client.leads7} leads in the last 7 days</p>
                {client.weeks.length === 0 ? (
                  <p className="note">No Meta spend history is loaded for this client, so there is no trend to draw.</p>
                ) : (
                  <Sparkline weeks={client.weeks} />
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function incomplete(grain: "month" | "week", key: string, windowEnd: string): boolean {
  if (!windowEnd) return false;
  if (grain === "month") {
    if (key !== windowEnd.slice(0, 7)) return false;
    const [year, month] = key.split("-").map(Number);
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return Number(windowEnd.slice(8, 10)) < last;
  }
  return key === weekOf(windowEnd) && new Date(`${windowEnd}T00:00:00Z`).getUTCDay() !== 0;
}

function weekOf(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - weekday + 1);
  return date.toISOString().slice(0, 10);
}

function Sparkline({ weeks }: { weeks: { key: string; spend: number; leads: number }[] }) {
  const maxSpend = Math.max(1, ...weeks.map((week) => week.spend));
  const maxLeads = Math.max(1, ...weeks.map((week) => week.leads));
  const spend = weeks.map((week, index) => `${(index / Math.max(1, weeks.length - 1)) * 160},${36 - (week.spend / maxSpend) * 28}`).join(" ");
  const leads = weeks.map((week, index) => `${(index / Math.max(1, weeks.length - 1)) * 160},${36 - (week.leads / maxLeads) * 28}`).join(" ");
  return (
    <svg className="spark" viewBox="0 0 160 40" role="img" aria-label="Spend and leads by week">
      <polyline points={spend} fill="none" stroke="#178a4b" strokeWidth="2" />
      <polyline points={leads} fill="none" stroke="#0f2744" strokeWidth="2" />
    </svg>
  );
}

function delta(current: number, prior: number | null): string {
  if (prior == null) return "No prior window";
  const change = current - prior;
  const sign = change > 0 ? "+" : "";
  return `${sign}${change.toFixed(change % 1 === 0 ? 0 : 2)} vs prior`;
}
