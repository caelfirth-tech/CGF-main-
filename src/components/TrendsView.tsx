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
  clients: { slug: string; name: string; spend7: number; leads7: number; cpl7: number | null; health: string }[];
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
          <div className="kpi"><span className="kicker">Window end</span><b className="kpi-text">{block.windowEnd}</b></div>
        </div>
      ) : null}
      <div className="chart-card" style={{ marginTop: 16 }}>
        <div className="kicker">{block.currency} spend and leads</div>
        {points.length === 0 ? (
          <p className="note">No Meta spend history is loaded for {block.currency} yet, so there is no month or week to compare.</p>
        ) : (
          <SpendLeadsChart data={chart} />
        )}
      </div>
      <div className="table-scroll" style={{ marginTop: 16 }}>
        <table>
          <thead>
            <tr><th>{grain === "month" ? "Month" : "Week"}</th><th>Spend</th><th>Leads</th><th>CPL</th><th>Vs prior</th></tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.key}>
                <td>{point.key}</td>
                <td>{money(point.spend, block.currency)}</td>
                <td>{point.leads}</td>
                <td>{point.cpl == null ? "—" : money(point.cpl, block.currency, 2)}</td>
                <td>{delta(point.spend, point.priorSpend)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="section">
        <h2>Per client, last 7 days</h2>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Client</th><th>Spend</th><th>Leads</th><th>CPL</th></tr></thead>
            <tbody>
              {block.clients.map((client) => (
                <tr key={client.slug}>
                  <td>{client.name}</td>
                  <td>{money(client.spend7, block.currency)}</td>
                  <td>{client.leads7}</td>
                  <td className={`cpl ${client.health}`}>{cplLabel(client.spend7, client.leads7, block.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function delta(current: number, prior: number | null): string {
  if (prior == null) return "No prior window";
  const change = current - prior;
  const sign = change > 0 ? "+" : "";
  return `${sign}${change.toFixed(change % 1 === 0 ? 0 : 2)} vs prior`;
}
