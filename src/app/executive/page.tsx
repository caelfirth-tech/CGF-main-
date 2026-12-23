import Link from "next/link";
import { PageFrame } from "@/components/PageFrame";
import { money } from "@/lib/format";
import { getExecutiveMoney } from "@/lib/os-data";
import { getSession } from "@/lib/roles";
import { sourceConnected } from "@/lib/sources";

export const dynamic = "force-dynamic";

export default async function ExecutivePage() {
  const session = await getSession();
  if (session?.role !== "executive") {
    return (
      <PageFrame path="/executive">
        <h1>Executive only</h1>
        <p className="sub">Company cash, profit, and margins are hidden from CSM accounts.</p>
        <p className="note"><Link href="/">Back to Overview</Link></p>
      </PageFrame>
    );
  }
  const finance = await getExecutiveMoney();
  return (
    <PageFrame path="/executive">
      <div className="page-head">
        <div>
          <h1>Company money</h1>
          <p className="sub">Executive-only totals. Missing Stripe stays blank.</p>
        </div>
      </div>
      {!sourceConnected("stripe") ? <div className="banner">Stripe is not connected.</div> : null}
      <div className="kpi-row">
        <div className="kpi">
          <span className="kicker">Stripe recent charges</span>
          {Object.entries(finance.stripe?.totals ?? {}).map(([currency, amount]) => (
            <b key={currency}>{money(amount, currency)} {currency}</b>
          ))}
          {finance.stripe?.totals && Object.keys(finance.stripe.totals).length > 0 ? null : <b>—</b>}
          <small className="note">Up to the last 500 charges, less refunds</small>
        </div>
        <div className="kpi">
          <span className="kicker">QuickBooks profit</span>
          <b>—</b>
          <small className="note">Not connected</small>
        </div>
      </div>
    </PageFrame>
  );
}
