import Link from "next/link";
import { PageFrame } from "@/components/PageFrame";
import { money } from "@/lib/format";
import { lifecycleLabel } from "@/lib/lifecycle";
import { getClientCashRows } from "@/lib/os-data";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const clients = await getClientCashRows();
  return (
    <PageFrame path="/clients">
      <div className="page-head">
        <div>
          <h1>Clients and cash</h1>
          <p className="sub">Per-client status, cash collected, billing, and renewal. Company totals are executive-only.</p>
        </div>
      </div>
      <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Client</th>
            <th>Status</th>
            <th>Paid</th>
            <th>Owed</th>
            <th>Renewal</th>
            <th>Upsell</th>
          </tr>
        </thead>
        <tbody>
          {clients.map((client) => (
            <tr key={client.slug}>
              <td><Link href={`/clients/${client.slug}`}>{client.name}</Link></td>
              <td><span className="pill">{lifecycleLabel(client.lifecycle)}</span></td>
              <td>{client.paid == null ? "—" : money(client.paid, "CAD")}</td>
              <td>{client.owed == null ? (client.billingStatus === "Due" ? "Due" : "Not available") : money(client.owed, "CAD")}</td>
              <td>{client.renewalDate ?? "—"}</td>
              <td>{client.upsell ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </PageFrame>
  );
}
