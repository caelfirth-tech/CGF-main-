import { PageFrame } from "@/components/PageFrame";
import { getSession } from "@/lib/roles";
import { sql } from "@/lib/db";
import { ready } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function ExecutiveAdsPage() {
  const session = await getSession();
  if (session?.role !== "executive") {
    return (
      <PageFrame path="/executive/ads">
        <h1>Executive only</h1>
        <p className="sub">CGF’s own ad account is hidden from CSM accounts.</p>
      </PageFrame>
    );
  }
  await ready();
  const account = await sql<{ name: string; meta_account_id: string }>(
    "select name, meta_account_id from ad_accounts where meta_account_id = '1384183329435078'",
  );
  return (
    <PageFrame path="/executive/ads">
      <div className="page-head">
        <div>
          <h1>CGF ads</h1>
          <p className="sub">CGF Media Corporation, act_1384183329435078. This account stays off the CSM ad report.</p>
        </div>
      </div>
      {account[0] ? (
        <div className="card">
          <h2>{account[0].name}</h2>
          <p className="note">{account[0].meta_account_id}</p>
        </div>
      ) : (
        <div className="banner">CGF’s own ad account is not in the current Meta snapshot. It is still excluded from CSM reports.</div>
      )}
    </PageFrame>
  );
}
