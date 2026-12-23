import { money } from "@/lib/format";
import { lifecycleLabel } from "@/lib/lifecycle";
import type { ClientRow } from "@/lib/types";

export function NotionContext({ client, compact = false }: { client: ClientRow; compact?: boolean }) {
  const bits = [
    lifecycleLabel(client.lifecycle),
    client.stage,
    client.hubStatus,
    client.defcon,
  ].filter(Boolean);
  return (
    <div className={compact ? "notion-context compact" : "notion-context"}>
      <div className="meta">{bits.join(" · ")}</div>
      {!compact ? (
        <div className="notion-grid">
          <Fact label="Trade" value={client.trade} />
          <Fact label="Offer" value={client.offer} />
          <Fact label="Service area" value={client.serviceArea} />
          <Fact label="Ad spend/day" value={client.adSpendDay} />
          <Fact label="Cash collected" value={client.cashCollected != null ? money(client.cashCollected, "CAD") : null} />
          <Fact label="Billing" value={client.billingStatus} />
        </div>
      ) : (
        <div className="note">
          {[client.trade, client.defcon, client.billingStatus].filter(Boolean).join(" · ") || "Notion context pending"}
        </div>
      )}
      {client.checkinNotes ? (
        <p className="note">
          Latest check-in{client.checkinAt ? ` ${client.checkinAt}` : ""}: {client.checkinNotes}
        </p>
      ) : null}
      <div className="right-actions" style={{ marginTop: 8 }}>
        {client.notionUrl ? (
          <a href={client.notionUrl} target="_blank" rel="noreferrer">
            Notion
          </a>
        ) : null}
        {client.statSheetUrl ? (
          <a href={client.statSheetUrl} target="_blank" rel="noreferrer">
            Stat Sheet
          </a>
        ) : null}
        {client.metaTrackerUrl ? (
          <a href={client.metaTrackerUrl} target="_blank" rel="noreferrer">
            Meta tracker
          </a>
        ) : null}
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <div className="kicker">{label}</div>
      <div>{value || "—"}</div>
    </div>
  );
}
