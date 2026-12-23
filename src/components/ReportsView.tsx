"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CplBars, SpendLeadsChart } from "@/components/Charts";
import { adsManagerUrl, cplLabel, money, pct, stamp } from "@/lib/format";
import { lifecycleLabel } from "@/lib/lifecycle";
import type { AgencyBlock, ClientCard, QuickView as QuickViewData, ReportsPayload } from "@/lib/queries";
import { QuickView } from "@/components/QuickView";
import { SyncButton } from "@/components/SyncButton";

export function ReportsView({
  payload,
  agency,
  quick,
}: {
  payload: ReportsPayload;
  agency: AgencyBlock[];
  quick: QuickViewData | null;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [openSlug, setOpenSlug] = useState(quick?.client.slug ?? null);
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
            Matched CGF clients only. When a campaign name contains CGF, totals count those campaigns. Otherwise results start on the Notion Launch Date. Click a card for Quick View.
          </p>
          {payload.sync.lastSyncedAt ? (
            <p className="kicker" style={{ marginTop: 10 }}>
              Synced {stamp(payload.sync.lastSyncedAt)} · Windows end {payload.sync.windowEnd ?? "—"} (complete days)
            </p>
          ) : (
            <p className="kicker" style={{ marginTop: 10 }}>
              Windows end {payload.sync.windowEnd ?? "—"} (complete days)
            </p>
          )}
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

      {!payload.sync.tokenConfigured ? (
        <div className="banner">Meta is not connected. Spend, leads, and CPL stay blank until the Meta token is available.</div>
      ) : null}

      {payload.cards.length === 0 && payload.sync.metaConnected ? (
        <div className="banner">No active clients to show.</div>
      ) : null}

      <div className="grid">
        {payload.cards.map((card) => (
          <ClientCardView key={card.client.slug} card={card} onOpen={setOpenSlug} />
        ))}
      </div>

      <LifecycleSection title="Onboarding" cards={payload.onboarding} onOpen={setOpenSlug} />
      <LifecycleSection title="Paused" cards={payload.paused} onOpen={setOpenSlug} />
      <LifecycleSection title="Churned" cards={payload.churned} onOpen={setOpenSlug} />
      {null}

      {payload.noAccount.length > 0 ? (
        <section className="section">
          <h2>Clients with no ad account shared</h2>
          <div className="plain-list">
            {payload.noAccount.map((client) => (
              <div className="plain-row" key={client.slug}>
                <div>
                  <strong>{client.name}</strong>
                  <div className="meta">{lifecycleLabel(client.lifecycle)}</div>
                </div>
                <Link href={`/c/${client.slug}`}>Full report</Link>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="agency">
        <h2>Agency view</h2>
        {agency.map((block) => (
          <AgencyView key={block.currency} block={block} />
        ))}
      </section>

      {openSlug ? <QuickView slug={openSlug} onClose={() => { setOpenSlug(null); router.push("/reports"); }} /> : null}
    </>
  );
}

function LifecycleSection({ title, cards, onOpen }: { title: string; cards: ClientCard[]; onOpen: (slug: string) => void }) {
  if (cards.length === 0) return null;
  return (
    <section className="section">
      <h2>{title}</h2>
      <div className="grid">
        {cards.map((card) => (
          <ClientCardView key={card.client.slug} card={card} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}

function ClientCardView({ card, onOpen }: { card: ClientCard; onOpen: (slug: string) => void }) {
  const currency = card.currency;
  return (
    <article className={`card ${card.health}`} onClick={() => onOpen(card.client.slug)}>
      <div className="card-top">
        <div>
          <h2><button className="linkish" onClick={() => onOpen(card.client.slug)}>{card.client.name}</button></h2>
          <div className="meta">{lifecycleLabel(card.client.lifecycle)}</div>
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
      <div className="card-actions">
        <button className="linkish" onClick={() => onOpen(card.client.slug)}>
          Open quick view
        </button>
        <div className="right-actions">
          <Link href={`/c/${card.client.slug}`} onClick={(event) => event.stopPropagation()}>Full report</Link>
          {card.accounts[0] ? (
            <a href={adsManagerUrl(card.accounts[0].metaAccountId)} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
              Ads Manager
            </a>
          ) : null}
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
