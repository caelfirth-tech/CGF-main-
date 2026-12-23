"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CplBars, SpendLeadsChart } from "@/components/Charts";
import { adsManagerUrl, cplLabel, money, pct, stamp } from "@/lib/format";
import type { AgencyBlock, ClientCard, QuickView, ReportsPayload } from "@/lib/queries";
import { SyncButton } from "@/components/SyncButton";
import { NotionContext } from "@/components/NotionContext";

export function ReportsView({
  payload,
  agency,
  quick,
}: {
  payload: ReportsPayload;
  agency: AgencyBlock[];
  quick: QuickView | null;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return payload.jump;
    return payload.jump.filter((client) => client.name.toLowerCase().includes(q));
  }, [payload.jump, query]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Client reports</h1>
          <p className="sub">
            Every client at a glance across 30, 14 and 7 days. Click a card for the ad-level read.
          </p>
          <p className="kicker" style={{ marginTop: 10 }}>
            Synced {stamp(payload.sync.lastSyncedAt)} · Windows end {payload.sync.windowEnd ?? "—"} (complete days)
          </p>
        </div>
        <div className="head-actions">
          <input
            className="input"
            placeholder="Look up a client"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            className="select"
            defaultValue=""
            onChange={(event) => {
              if (event.target.value) router.push(`/reports?client=${event.target.value}`);
            }}
          >
            <option value="">Open a client report…</option>
            {matches.map((client) => (
              <option key={client.slug} value={client.slug}>
                {client.name}
              </option>
            ))}
          </select>
          <SyncButton />
        </div>
      </div>

      {!payload.sync.metaConnected ? (
        <div className="banner">
          Meta is not connected. Add META_ACCESS_TOKEN or ingest a real Meta snapshot. Sample clients are not used.
        </div>
      ) : payload.sync.source !== "meta" ? (
        <div className="banner">
          Showing {payload.sync.accountCount} real Meta ad accounts
          {payload.sync.matchedCount ? ` · ${payload.sync.matchedCount} matched to Notion Client HUB` : ""}.
          {payload.sync.tokenConfigured
            ? " Use Sync Meta to refresh live spend."
            : " Live spend sync needs META_ACCESS_TOKEN on the published app."}
        </div>
      ) : null}

      <div className="grid">
        {payload.cards.map((card) => (
          <ClientCardView key={card.client.slug} card={card} />
        ))}
      </div>

      <LifecycleSection title="Onboarding" cards={payload.onboarding} />
      <LifecycleSection title="Paused" cards={payload.paused} />
      <LifecycleSection title="Churned" cards={payload.churned} />
      <LifecycleSection title="Unmatched Meta accounts" cards={payload.unmatched} />

      <section className="section">
        <h2>No spend in 30 days</h2>
        <div className="plain-list">
          {payload.noSpend.map((row) => (
            <div className="plain-row" key={row.client.slug}>
              <div>
                <strong>{row.client.name}</strong>
                <div className="meta">
                  {row.reason} · {row.client.stage}
                </div>
              </div>
              <div className="right-actions">
                <Link href={`/c/${row.client.slug}`}>Full report</Link>
                {row.accounts[0] ? (
                  <a href={adsManagerUrl(row.accounts[0].metaAccountId)} target="_blank" rel="noreferrer">
                    Ads Manager
                  </a>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Clients with no ad account shared</h2>
        <div className="plain-list">
          {payload.noAccount.map((client) => (
            <div className="plain-row" key={client.slug}>
              <div>
                <strong>{client.name}</strong>
                <div className="meta">{client.stage}</div>
              </div>
              <Link href={`/c/${client.slug}`}>Full report</Link>
            </div>
          ))}
        </div>
      </section>

      <section className="agency">
        <h2>Agency view</h2>
        {agency.map((block) => (
          <AgencyView key={block.currency} block={block} />
        ))}
      </section>

      {quick ? <QuickDrawer quick={quick} /> : null}
    </>
  );
}

function LifecycleSection({ title, cards }: { title: string; cards: ClientCard[] }) {
  if (cards.length === 0) return null;
  return (
    <section className="section">
      <h2>{title}</h2>
      <div className="grid">
        {cards.map((card) => (
          <ClientCardView key={card.client.slug} card={card} />
        ))}
      </div>
    </section>
  );
}

function ClientCardView({ card }: { card: ClientCard }) {
  const currency = card.currency;
  return (
    <article className={`card ${card.health}`}>
      <div className="card-top">
        <div>
          <h2>{card.client.name}</h2>
          <div className="meta">
            Target ${card.client.cplTargetLow} to ${card.client.cplTargetHigh} CPL · {card.client.stage}
            {card.client.hubStatus ? ` · ${card.client.hubStatus}` : ""}
          </div>
          <NotionContext client={card.client} compact />
        </div>
        <div className={`cpl ${card.health}`}>
          {card.windows["7d"].leads > 0
            ? cplLabel(card.windows["7d"].spend, card.windows["7d"].leads, currency)
            : card.windows["7d"].spend > 0
              ? "No leads"
              : "—"}
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Window</th>
            <th>Spend</th>
            <th>Leads</th>
            <th>CPL</th>
          </tr>
        </thead>
        <tbody>
          {(["30d", "14d", "7d"] as const).map((key) => {
            const window = card.windows[key];
            return (
              <tr key={key}>
                <td>{window.label}</td>
                <td>{money(window.spend, currency)}</td>
                <td>{window.leads}</td>
                <td className={`cpl ${key === "7d" ? card.health : ""}`}>
                  {cplLabel(window.spend, window.leads, currency)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {card.pausedSpend30 > 0 ? (
        <p className="note">Plus {money(card.pausedSpend30, currency)} in paused campaigns over 30 days.</p>
      ) : null}
      <div className="card-actions">
        <Link className="linkish" href={`/reports?client=${card.client.slug}`}>
          Open quick view
        </Link>
        <div className="right-actions">
          <Link href={`/c/${card.client.slug}`}>Full report</Link>
          {card.accounts.map((account) => (
            <a key={account.id} href={adsManagerUrl(account.metaAccountId)} target="_blank" rel="noreferrer">
              Ads Manager
            </a>
          ))}
        </div>
      </div>
    </article>
  );
}

function AgencyView({ block }: { block: AgencyBlock }) {
  const [windowKey, setWindowKey] = useState<"max" | "30d" | "14d" | "7d">("7d");
  const metrics = block.windows[windowKey];
  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <div className="kicker">{block.currency} agency view</div>
          <p className="sub">Windows end {block.windowEnd} · complete days</p>
        </div>
        <div className="switch">
          {(["max", "30d", "14d", "7d"] as const).map((key) => (
            <button key={key} className={windowKey === key ? "on" : ""} onClick={() => setWindowKey(key)}>
              {key === "max" ? "Max" : key.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <div className="kpi-row">
        <div className="kpi"><span className="kicker">Spend</span><b>{money(metrics.spend, block.currency)}</b></div>
        <div className="kpi">
          <span className="kicker">Leads</span>
          <b>{metrics.leads}</b>
          <small className="note">{metrics.leadsForm} form · {metrics.leadsWebsite} website</small>
        </div>
        <div className="kpi"><span className="kicker">CPL</span><b>{cplLabel(metrics.spend, metrics.leads, block.currency)}</b></div>
        <div className="kpi"><span className="kicker">Clients spending</span><b>{block.clients.filter((c) => c.spend > 0).length}</b></div>
        <div className="kpi">
          <span className="kicker">CTR</span>
          <b>{metrics.ctr != null ? pct(metrics.ctr) : "—"}</b>
          <small className="note">{metrics.impressions.toLocaleString()} impressions</small>
        </div>
      </div>
      <div className="charts">
        <div className="chart-card">
          <div className="kicker">Spend and leads, daily</div>
          <SpendLeadsChart data={block.daily} />
        </div>
        <div className="chart-card">
          <div className="kicker">CPL against target, 7 days</div>
          <CplBars data={block.cplBars} />
        </div>
      </div>
      <div className="chart-card">
        <div className="kicker">Client breakdown</div>
        <table>
          <thead>
            <tr><th>Client</th><th>Spend</th><th>Leads</th><th>CPL</th></tr>
          </thead>
          <tbody>
            {block.clients.map((client) => (
              <tr key={client.slug}>
                <td><Link href={`/c/${client.slug}`}>{client.name}</Link></td>
                <td>{money(client.spend, block.currency)}</td>
                <td>{client.leads}</td>
                <td className={`cpl ${client.health}`}>{client.cpl != null ? money(client.cpl, block.currency, 2) : "No leads"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="chart-card">
        <div className="kicker">Top 25 active campaigns</div>
        <table>
          <thead>
            <tr><th>Campaign</th><th>Client</th><th>Account</th><th>Spend</th><th>Leads</th><th>CPL</th><th>Top ad share</th></tr>
          </thead>
          <tbody>
            {block.campaigns.map((campaign) => (
              <tr key={campaign.id}>
                <td>{campaign.name}</td>
                <td>{campaign.client}</td>
                <td>{campaign.account}</td>
                <td>{money(campaign.spend, block.currency)}</td>
                <td>{campaign.leads}</td>
                <td>{campaign.cpl != null ? money(campaign.cpl, block.currency, 2) : "No leads"}</td>
                <td>{pct(campaign.topAdShare)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function QuickDrawer({ quick }: { quick: QuickView }) {
  const router = useRouter();
  const [range, setRange] = useState<"30d" | "14d" | "7d">("7d");
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") router.push("/reports");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
  return (
    <>
      <button className="drawer-backdrop" aria-label="Close quick view" onClick={() => router.push("/reports")} />
      <aside className="drawer">
        <div className="page-head">
          <div>
            <h2>{quick.client.name}</h2>
            <p className="meta">
              Target ${quick.client.cplTargetLow} to ${quick.client.cplTargetHigh} CPL · {quick.client.stage}
            </p>
          </div>
          <button className="btn ghost" onClick={() => router.push("/reports")}>Close</button>
        </div>
        <div className="form-row">
          <Link className="btn" href={`/c/${quick.client.slug}`}>Open full report</Link>
          <div className="switch">
            {(["30d", "14d", "7d"] as const).map((key) => (
              <button key={key} className={range === key ? "on" : ""} onClick={() => setRange(key)}>
                {key.toUpperCase()}
              </button>
            ))}
          </div>
          {quick.accounts.map((account) => (
            <a key={account.id} className="btn" href={adsManagerUrl(account.metaAccountId)} target="_blank" rel="noreferrer">
              Ads Manager
            </a>
          ))}
        </div>
        <table>
          <thead>
            <tr><th>Window</th><th>Spend</th><th>Leads</th><th>CPL</th></tr>
          </thead>
          <tbody>
            {quick.windows.map((window) => (
              <tr key={window.key} className={window.key === range || (range === "7d" && window.key === "7d") ? "on" : ""}>
                <td>{window.label}</td>
                <td>{money(window.spend, quick.currency)}</td>
                <td>{window.leads}</td>
                <td className={`cpl ${window.key === "7d" ? quick.health : ""}`}>
                  {cplLabel(window.spend, window.leads, quick.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="chart-card" style={{ marginTop: 16 }}>
          <div className="kicker">Daily, last 7 days</div>
          <SpendLeadsChart data={quick.daily} />
          <p className="note">Bars are daily spend, the line is daily leads. Last {range.toUpperCase()} complete days.</p>
        </div>
        <div className="section">
          <div className="kicker">Campaigns, last 7 days</div>
          <p className="note">Every active campaign on its own line, ranked by share of spend.</p>
          <div className="plain-list" style={{ marginTop: 10 }}>
            {quick.campaigns.map((campaign) => (
              <div className="plain-row" key={campaign.id}>
                <div>
                  <strong>{campaign.name}</strong>
                  <div className="meta">
                    {pct(campaign.share)} of spend · {campaign.adsDelivering} ads delivering · {campaign.objective}
                  </div>
                </div>
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <div>{money(campaign.spend, quick.currency)}</div>
                  <div className="note" style={{ whiteSpace: "nowrap" }}>{campaign.leads} leads · {cplLabel(campaign.spend, campaign.leads, quick.currency)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
        {quick.warnings.map((warning) => (
          <div className="warnbox" key={warning}>{warning}</div>
        ))}
      </aside>
    </>
  );
}
