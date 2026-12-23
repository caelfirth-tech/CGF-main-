"use client";

import { useState } from "react";
import { QuickView } from "@/components/QuickView";
import { money } from "@/lib/format";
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
  return (
    <>
      <div className="kpi-row five">
        <div className="kpi"><span className="kicker">Active clients</span><b>{tiles.active}</b></div>
        <div className="kpi"><span className="kicker">Live now</span><b>{tiles.live}</b></div>
        <div className="kpi"><span className="kicker">Not live</span><b>{tiles.notLive}</b></div>
        <div className="kpi"><span className="kicker">Billing due</span><b>{tiles.billingDue}</b></div>
        <div className="kpi"><span className="kicker">Renewals</span><b>{tiles.renewals}</b></div>
      </div>
      {groups.map((group) => (
        <section className="section" key={group.stage}>
          <h2>{group.stage}</h2>
          {group.clients.length === 0 ? <p className="note">No clients in this stage.</p> : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Lifecycle</th>
                    <th>Ads</th>
                    <th>Paid</th>
                    <th>Owed</th>
                    <th>Renewal</th>
                    <th>Upsell</th>
                    <th>Health</th>
                    <th>Next action</th>
                  </tr>
                </thead>
                <tbody>
                  {group.clients.map((client) => (
                    <tr key={client.slug} className="click-row" onClick={() => setSlug(client.slug)}>
                      <td>
                        <button className="linkish" onClick={() => setSlug(client.slug)}>{client.name}</button>
                      </td>
                      <td><span className="pill">{lifecycleLabel(client.lifecycle)}</span></td>
                      <td>{client.liveLabel}</td>
                      <td>{client.paid == null ? "—" : money(client.paid, "CAD")}</td>
                      <td>{client.owed}</td>
                      <td>{client.renewalDate ?? "—"}</td>
                      <td>{client.upsell}</td>
                      <td>
                        <span className="health-label">
                          <span className={`health-dot ${client.health}`} />
                          {client.score}
                        </span>
                      </td>
                      <td>{client.nextAction}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
      {slug ? <QuickView slug={slug} onClose={() => setSlug(null)} /> : null}
    </>
  );
}
