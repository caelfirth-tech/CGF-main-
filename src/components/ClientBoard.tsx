"use client";

import { useState } from "react";
import { QuickView } from "@/components/QuickView";
import { cplLabel, money } from "@/lib/format";
import type { BoardClient } from "@/lib/board";

export function ClientBoard({
  tiles,
  groups,
}: {
  tiles: {
    every: number;
    live: number;
    notLive: number;
    pending: number;
    endingSoon: number;
    billingDue: number;
    healthWatch: number;
    whatsappWaiting: number;
    openTasks: number;
  };
  groups: { stage: string; clients: BoardClient[] }[];
}) {
  const [slug, setSlug] = useState<string | null>(null);
  const [table, setTable] = useState(false);
  return (
    <>
      <div className="kpi-row desk-tiles">
        <div className="kpi"><span className="kicker">Every client</span><b>{tiles.every}</b></div>
        <div className="kpi"><span className="kicker">Live now</span><b>{tiles.live}</b></div>
        <div className="kpi"><span className="kicker">Not live yet</span><b>{tiles.notLive}</b></div>
        <div className="kpi"><span className="kicker">Pending</span><b>{tiles.pending}</b></div>
        <div className="kpi"><span className="kicker">Ending in 14 days</span><b>{tiles.endingSoon}</b></div>
        <div className="kpi"><span className="kicker">Billing due</span><b>{tiles.billingDue}</b></div>
        <div className="kpi"><span className="kicker">Health watch</span><b>{tiles.healthWatch}</b></div>
        <div className="kpi"><span className="kicker">WhatsApp waiting</span><b>{tiles.whatsappWaiting}</b></div>
        <div className="kpi"><span className="kicker">Open tasks</span><b>{tiles.openTasks}</b></div>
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
    <article className={`client-card ${client.health}${client.term.endingFlag ? ` ending-${client.term.endingFlag}` : ""}`} onClick={onOpen}>
      <div className="card-top">
        <div>
          <h2>{client.name}</h2>
          <div className="meta">Notion {client.stage} · {client.deskGroup} · {client.liveLabel}</div>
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
      <div className="term-block">
        <div className="client-facts">
          <div><span className="kicker">Term</span><b>{client.term.termLabel}</b></div>
          <div><span className="kicker">Progress</span><b>{client.term.start ? client.term.dayLabel : "Not started"}</b></div>
          <div><span className="kicker">Start</span><b>{client.term.start ?? "Not started"}</b></div>
          <div><span className="kicker">End</span><b>{client.term.end ?? (client.term.ongoing ? "Ongoing" : "Not recorded")}</b></div>
          <div><span className="kicker">Days</span><b>{client.term.start ? client.term.daysLeftLabel : "Not started"}</b></div>
          <div><span className="kicker">Through term</span><b>{client.term.percent == null ? (client.term.ongoing ? "Ongoing" : "Not recorded") : `${client.term.percent}%`}</b></div>
          <div><span className="kicker">Deal type</span><b>{client.dealType}</b></div>
          <div><span className="kicker">Last paid</span><b>{client.lastPaid ?? "Not recorded"}</b></div>
          <div><span className="kicker">Ads launched</span><b>{client.term.adsLaunched ?? "Not yet"}</b></div>
        </div>
        {client.term.percent != null ? <div className="term-bar"><i style={{ width: `${client.term.percent}%` }} /></div> : null}
        {client.term.endingFlag ? <p className={`note ${client.term.endingFlag === "high" ? "flag-high" : "flag-medium"}`}>{client.term.endingFlag === "high" ? "Program ends within 7 days." : "Program ends within 21 days."}</p> : null}
      </div>
      <div className="activity-strip">
        <p><span className="kicker">WhatsApp</span> {client.whatsapp ? `${client.whatsapp.side === "client" ? "Client" : "CGF"} · ${client.whatsapp.sender} · ${client.whatsapp.text}` : client.whatsappNote}{client.whatsapp?.waiting ? " · We owe a reply" : ""}</p>
        <p><span className="kicker">Tasks</span> {client.openTasks} open{client.nextTask ? ` · ${client.nextTask}` : ""}</p>
        <p><span className="kicker">Tickets</span> {client.openTickets} open</p>
        <p><span className="kicker">Meeting</span> {client.latestMeeting ?? "No meeting matched"}</p>
      </div>
      <div className="next-action">{client.nextAction}</div>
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
    </article>
  );
}

function CompactTable({ clients, onOpen }: { clients: BoardClient[]; onOpen: (slug: string) => void }) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Client</th><th>Term</th><th>Days</th><th>Ads</th><th>Paid</th><th>Owed</th><th>Health</th><th>Next action</th>
          </tr>
        </thead>
        <tbody>
          {clients.map((client) => (
            <tr key={client.slug} className="click-row" onClick={() => onOpen(client.slug)}>
              <td>{client.name}</td>
              <td>{client.term.termLabel}</td>
              <td>{client.term.daysLeftLabel}</td>
              <td>{client.liveLabel}</td>
              <td>{client.paid == null ? "—" : money(client.paid, "CAD")}</td>
              <td>{client.owed}</td>
              <td><span className={`health-meter ${client.health}`}><b>{client.score}</b></span></td>
              <td>{client.nextAction}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
