"use client";

import { useState } from "react";
import { QuickView } from "@/components/QuickView";
import { money } from "@/lib/format";
import { lifecycleLabel } from "@/lib/lifecycle";

type Row = {
  slug: string;
  name: string;
  lifecycle: string;
  health: string;
  paid: number | null;
  owedLabel: string;
  renewalDate: string | null;
  upsell: string;
};

export function OverviewClients({ clients }: { clients: Row[] }) {
  const [slug, setSlug] = useState<string | null>(null);
  return (
    <>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Client</th>
              <th>Status</th>
              <th>Health</th>
              <th>Paid</th>
              <th>Owed</th>
              <th>Renewal</th>
              <th>Upsell</th>
            </tr>
          </thead>
          <tbody>
            {clients.map((client) => (
              <tr key={client.slug} className="click-row" onClick={() => setSlug(client.slug)}>
                <td><button className="linkish" onClick={() => setSlug(client.slug)}>{client.name}</button></td>
                <td><span className="pill">{lifecycleLabel(client.lifecycle)}</span></td>
                <td>
                  <span className="health-label">
                    <span className={`health-dot ${client.health}`} />
                    {client.health === "good" ? "Healthy" : client.health === "warn" ? "Watch" : client.health === "bad" ? "At risk" : "No signal"}
                  </span>
                </td>
                <td>{client.paid == null ? "—" : money(client.paid, "CAD")}</td>
                <td>{client.owedLabel}</td>
                <td>{client.renewalDate ?? "—"}</td>
                <td>{client.upsell}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {slug ? <QuickView slug={slug} onClose={() => setSlug(null)} /> : null}
    </>
  );
}
