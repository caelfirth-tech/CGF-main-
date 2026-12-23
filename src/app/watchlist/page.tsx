import Link from "next/link";
import { PageFrame } from "@/components/PageFrame";
import { getWatchlist } from "@/lib/os-data";

export const dynamic = "force-dynamic";

export default async function WatchlistPage() {
  const rows = await getWatchlist();
  return (
    <PageFrame path="/watchlist">
      <div className="page-head">
        <div>
          <h1>Watchlist</h1>
          <p className="sub">Clients with DEFCON 1, billing due, or a paused status.</p>
        </div>
      </div>
      <div className="plain-list">
        {rows.length === 0 ? <div className="banner">No watchlist items from the current Notion status.</div> : null}
        {rows.map((row) => (
          <div className="plain-row" key={row.slug}>
            <div>
              <strong>{row.name}</strong>
              <div className="note">{row.reason}</div>
            </div>
            <Link href={`/clients/${row.slug}`}>Open</Link>
          </div>
        ))}
      </div>
    </PageFrame>
  );
}
