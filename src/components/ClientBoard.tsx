"use client";

import { useState } from "react";
import { QuickView } from "@/components/QuickView";
import { cplLabel, money } from "@/lib/format";
import { lifecycleLabel } from "@/lib/lifecycle";
import type { BoardClient } from "@/lib/board";

export function ClientBoard({
  tiles,
  groups,
}: {
  tiles: { active: number; live: number; notLive: number; billingDue: number; renewals: number };
  groups: { stage: string; clients: BoardClient[] }[];
}) {
  const [slug, setSlug] = useState<string | null>(null);
  const [table, setTable] = useState(false);
  return (
    <>
      <div className="kpi-row five">
        <div className="kpi"><span className="kicker">Active clients</span><b>{tiles.active}</b></div>
        <div className="kpi"><span className="kicker">Live now</span><b>{tiles.live}</b></div>
        <div className="kpi"><span className="kicker">Not live</span><b>{tiles.notLive}</b></div>
        <div className="kpi"><span className="kicker">Billing due</span><b>{tiles.billingDue}</b></div>
        <div className="kpi"><span className="kicker">Renewals</span><b>{tiles.renewals}</b></div>
      </div>
      <div className="head-actions" style={{ margin: "14px 0" }}>
        <div className="switch">
          <button className={table ? "" : "on"} onClick={() => setTable(false)}>Cards</button>
          <button className={table ? "on" : ""} onClick={() => setTable(true)}>Compact table</button>
        </div>
      </div>
      {groups.map((group) => (
        <section className="section" key={group.stage}>
          <h2>{group.stage} <span className="note">{group.clients.length}</span></h2>
          {group.clients.length === 0 ? <p className="note">No clients in this stage.</p> : table ? (
            <CompactTable clients={group.clients} onOpen={setSlug} />
          ) : (
            <div className="client-board">
              {group.clients.map((client) => (
                <ClientCard key={client.slug} client={client} onOpen={() => setSlug(client.slug)} />
              ))}
            </div>
          )}
        </section>
      ))}
      {slug ? <QuickView slug={slug} onClose={() => setSlug(null)} /> : null}
    </>
  );
}

function ClientCard({ client, onOpen }: { client: BoardClient; onOpen: () => void }) {
  const paid = client.paid;
  const owed = client.owedAmount;
  const both = paid != null && owed != null;
  const total = both ? paid + owed : 0;
  const paidShare = both && total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : both ? 100 : 0;
  return (
    <article className={`client-card ${client.health}`} onClick={onOpen}>
      <div className="card-top">
        <div>
          <h2>{client.name}</h2>
          <div className="meta">{lifecycleLabel(client.lifecycle)} · {client.liveLabel}</div>
        </div>
        <div className={`health-meter ${client.health}`}>
          <b>{client.score}</b>
          <span className="meter"><i style={{ width: `${client.score}%` }} /></span>
        </div>
      </div>
      <div className="client-facts">
        <div><span className="kicker">Ads</span><b>{client.liveLabel}</b></div>
        <div>
          <span className="kicker">CPL vs target</span>
          <b className={`cpl ${client.cplHealth}`}>
            {client.target == null ? "No target" : `${cplLabel(client.spend7, client.leads7, client.currency)} / ${money(client.target, client.currency)}`}
          </b>
        </div>
        <div><span className="kicker">Renewal</span><b>{client.renewalDate ?? "Not recorded"}</b></div>
        <div><span className="kicker">Upsell</span><b>{client.upsell}</b></div>
      </div>
      <div className="cash-line">
        <span>Paid {paid == null ? "not recorded" : money(paid, "CAD")}</span>
        <span>Owed {client.owed}</span>
      </div>
      {both ? (
        <div className="cash-bar" aria-label={`Paid ${paidShare}% of paid plus owed`}>
          <i style={{ width: `${paidShare}%` }} />
        </div>
      ) : (
        <p className="note">Paid and owed are not both recorded, so there is no cash bar.</p>
      )}
      <div className="next-action">{client.nextAction}</div>
    </article>
  );
}

function CompactTable({ clients, onOpen }: { clients: BoardClient[]; onOpen: (slug: string) => void }) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Client</th><th>Ads</th><th>CPL</th><th>Paid</th><th>Owed</th><th>Renewal</th><th>Upsell</th><th>Health</th><th>Next action</th>
          </tr>
        </thead>
        <tbody>
          {clients.map((client) => (
            <tr key={client.slug} className="click-row" onClick={() => onOpen(client.slug)}>
              <td>{client.name}</td>
              <td>{client.liveLabel}</td>
              <td className={`cpl ${client.cplHealth}`}>{cplLabel(client.spend7, client.leads7, client.currency)}</td>
              <td>{client.paid == null ? "—" : money(client.paid, "CAD")}</td>
              <td>{client.owed}</td>
              <td>{client.renewalDate ?? "—"}</td>
              <td>{client.upsell}</td>
              <td><span className={`health-meter ${client.health}`}><b>{client.score}</b></span></td>
              <td>{client.nextAction}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
