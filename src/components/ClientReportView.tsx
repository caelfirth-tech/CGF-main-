"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MonthChart, SpendLeadsChart, TrendChart } from "@/components/Charts";
import { adsManagerUrl, cplLabel, money, pct, shortDateYear } from "@/lib/format";
import type { ClientReport } from "@/lib/queries";
import { NotionContext } from "@/components/NotionContext";

export function ClientReportView({ report }: { report: ClientReport }) {
  const router = useRouter();
  const [tierWindow, setTierWindow] = useState<"30d" | "14d" | "7d">("30d");
  const [monthRange, setMonthRange] = useState<"12" | "24" | "all">("12");
  const [openHistory, setOpenHistory] = useState(false);
  const [target, setTarget] = useState(String(report.client.cplTargetHigh));
  const tiers = report.tiers[tierWindow];
  const months = useMemo(() => {
    if (monthRange === "all") return report.months;
    return report.months.slice(monthRange === "12" ? -12 : -24);
  }, [monthRange, report.months]);

  async function saveTarget() {
    const value = Number(target);
    if (!Number.isFinite(value)) return;
    await fetch(`/api/clients/${report.client.slug}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cplTargetHigh: value, cplTargetLow: Math.min(report.client.cplTargetLow, value) }),
    });
    router.refresh();
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="kicker">Client report</div>
          <h1>{report.client.name}</h1>
          <p className="note">{report.campaignScope === "cgf" ? "Totals count campaigns with CGF in the name." : "No campaign name contains CGF, so totals start on the Launch Date when that date exists."}</p>
          <NotionContext client={report.client} />
          <div className="form-row" style={{ marginTop: 10 }}>
            <span className="note">CPL target</span>
            <input className="input" value={target} onChange={(event) => setTarget(event.target.value)} style={{ width: 90 }} />
            <button className="btn" onClick={saveTarget}>Save</button>
          </div>
        </div>
        <div className="head-actions">
          <select
            className="select"
            value={report.client.slug}
            onChange={(event) => router.push(`/c/${event.target.value}`)}
          >
            {report.clients.map((client) => (
              <option key={client.slug} value={client.slug}>{client.name}</option>
            ))}
          </select>
          <Link className="btn" href="/reports">All clients</Link>
          {report.accounts.map((account) => (
            <a key={account.id} className="btn" href={adsManagerUrl(account.metaAccountId)} target="_blank" rel="noreferrer">
              Ads Manager
            </a>
          ))}
        </div>
      </div>

      <div className="report-kpis">
        {report.windows.map((window) => (
          <div className="kpi" key={window.key}>
            <span className="kicker">{window.label}</span>
            <b>{money(window.spend, report.currency)}</b>
            <small className="note" style={{ display: "block" }}>
              {window.leads} leads · {cplLabel(window.spend, window.leads, report.currency)}
            </small>
            <small className="note" style={{ display: "block" }}>
              {window.start ? `${shortDateYear(window.start)} – ${shortDateYear(window.end)}` : ""}
            </small>
          </div>
        ))}
      </div>

      <div className="charts">
        <div className="chart-card">
          <div className="kicker">Trend, max to 7 days</div>
          <TrendChart data={report.trend} target={report.client.cplTargetHigh} />
        </div>
        <div className="chart-card">
          <div className="kicker">Daily, last 30 days</div>
          <SpendLeadsChart data={report.daily30} />
        </div>
      </div>

      <section className="section">
        <h2>What changed</h2>
        <div className="plain-list">
          {report.insights.map((insight) => (
            <div className="plain-row" key={insight}>{insight}</div>
          ))}
        </div>
        {report.warnings.map((warning) => (
          <div className="warnbox" key={warning}>{warning}</div>
        ))}
      </section>

      <section className="section">
        <div className="page-head">
          <h2>SOP 019 tiers</h2>
          <div className="switch">
            {(["30d", "14d", "7d"] as const).map((key) => (
              <button key={key} className={tierWindow === key ? "on" : ""} onClick={() => setTierWindow(key)}>
                {key.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <div className="tier-grid">
          {(["Driver", "Primary signal", "Secondary signal"] as const).map((tier) => {
            const ads = tiers.filter((ad) => ad.tier === tier);
            const spend = ads.reduce((sum, ad) => sum + ad.spend, 0);
            return (
              <div className="card" key={tier}>
                <div className="kicker">{tier}</div>
                <b>{ads.length} ads · {money(spend, report.currency)}</b>
                <p className="note">
                  {tier === "Driver"
                    ? "Top ads making up the first ~50% of spend."
                    : tier === "Primary signal"
                      ? "Outside Drivers, at least 10% of spend."
                      : "Under 10% of spend."}
                </p>
              </div>
            );
          })}
        </div>
        <div className="chart-card" style={{ marginTop: 12 }}>
          <div className="kicker">Spend distribution</div>
          <div className="stack" style={{ marginTop: 10 }}>
            {tiers.slice(0, 12).map((ad) => (
              <div key={ad.id}>
                <div className="form-row" style={{ justifyContent: "space-between" }}>
                  <span>{ad.name}</span>
                  <span className="note">{pct(ad.share)} · {ad.tier}</span>
                </div>
                <div className="bar">
                  <span
                    style={{
                      width: `${Math.max(2, ad.share * 100)}%`,
                      background: ad.tier === "Driver" ? "var(--good)" : ad.tier === "Primary signal" ? "var(--warn)" : "#666",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <h2>Campaign breakdown</h2>
        <table>
          <thead>
            <tr><th>Campaign</th><th>Status</th><th>Spend</th><th>Leads</th><th>CPL</th><th>Share</th></tr>
          </thead>
          <tbody>
            {report.campaignBreakdown.length === 0 ? (
              <tr><td colSpan={6}>No campaign spend is in the current CGF or Launch Date window.</td></tr>
            ) : report.campaignBreakdown.map((campaign) => (
              <tr key={campaign.id}>
                <td>{campaign.name}</td>
                <td>{campaign.status}</td>
                <td>{money(campaign.spend, report.currency)}</td>
                <td>{campaign.leads}</td>
                <td>{cplLabel(campaign.spend, campaign.leads, report.currency)}</td>
                <td>{pct(campaign.share)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="section">
        <h2>Ad-level table</h2>
        <table>
          <thead>
            <tr><th>#</th><th>Ad</th><th>Tier</th><th>Share</th><th>Spend</th><th>Leads</th><th>CPL</th><th>CTR</th><th>Campaign</th></tr>
          </thead>
          <tbody>
            {report.ads.map((ad, index) => (
              <tr key={ad.id}>
                <td>{index + 1}</td>
                <td>{ad.name}</td>
                <td>{ad.tier}</td>
                <td>{pct(ad.share)}</td>
                <td>{money(ad.spend, report.currency)}</td>
                <td>{ad.leads}</td>
                <td>{cplLabel(ad.spend, ad.leads, report.currency)}</td>
                <td>{ad.ctr != null ? pct(ad.ctr) : "—"}</td>
                <td>{ad.campaignName}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="section">
        <h2>Campaign concentration</h2>
        <table>
          <thead>
            <tr><th>Campaign</th><th>Top ad share</th><th>Read</th></tr>
          </thead>
          <tbody>
            {report.campaignBreakdown.map((campaign) => (
              <tr key={campaign.id}>
                <td>{campaign.name}</td>
                <td>{pct(campaign.topAdShare)}</td>
                <td>{campaign.concentration}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {report.otherCampaigns.length > 0 || report.otherAds.length > 0 ? (
        <details className="section other-ads">
          <summary>Other ads in this account</summary>
          <p className="note">These campaigns do not have CGF in the name. They are left out of the totals above.</p>
          <table>
            <thead><tr><th>Campaign</th><th>Status</th><th>Spend</th><th>Leads</th><th>CPL</th></tr></thead>
            <tbody>
              {report.otherCampaigns.map((campaign) => (
                <tr key={campaign.id}>
                  <td>{campaign.name}</td>
                  <td>{campaign.status}</td>
                  <td>{money(campaign.spend, report.currency)}</td>
                  <td>{campaign.leads}</td>
                  <td>{cplLabel(campaign.spend, campaign.leads, report.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <table>
            <thead><tr><th>Ad</th><th>Campaign</th><th>Spend</th><th>Leads</th></tr></thead>
            <tbody>
              {report.otherAds.map((ad) => (
                <tr key={ad.id}>
                  <td>{ad.name}</td>
                  <td>{ad.campaignName}</td>
                  <td>{money(ad.spend, report.currency)}</td>
                  <td>{ad.leads}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ) : null}

      <section className="section">
        <h2>Tier changes</h2>
        <table>
          <thead>
            <tr><th>Ad</th><th>30 days</th><th>7 days</th><th>30d spend</th><th>7d spend</th></tr>
          </thead>
          <tbody>
            {report.tierChanges.length === 0 ? (
              <tr><td colSpan={5}>No tier changes between 30 days and 7 days.</td></tr>
            ) : report.tierChanges.map((row) => (
              <tr key={row.name}>
                <td>{row.name}</td>
                <td>{row.from}</td>
                <td>{row.to}</td>
                <td>{money(row.spend30, report.currency)}</td>
                <td>{money(row.spend7, report.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="section">
        <h2>Period movement</h2>
        <table>
          <thead>
            <tr><th>Window</th><th>Spend</th><th>Leads</th><th>CPL</th></tr>
          </thead>
          <tbody>
            {[
              report.windows.find((window) => window.key === "7d"),
              report.prior7,
              report.prior23,
            ].map((window) => window ? (
              <tr key={window.label}>
                <td>{window.label}</td>
                <td>{money(window.spend, report.currency)}</td>
                <td>{window.leads}</td>
                <td>{cplLabel(window.spend, window.leads, report.currency)}</td>
              </tr>
            ) : null)}
          </tbody>
        </table>
      </section>

      <section className="section">
        <div className="page-head">
          <h2>Month by month</h2>
          <div className="switch">
            {(["12", "24", "all"] as const).map((key) => (
              <button key={key} className={monthRange === key ? "on" : ""} onClick={() => setMonthRange(key)}>
                {key === "all" ? "All" : `${key}m`}
              </button>
            ))}
          </div>
        </div>
        <div className="chart-card">
          <MonthChart data={months} />
        </div>
      </section>

      <section className="section">
        <button className="btn" onClick={() => setOpenHistory((value) => !value)}>
          {openHistory ? "Hide campaign history" : "Show campaign history"}
        </button>
        {openHistory ? (
          <table>
            <thead>
              <tr><th>Campaign</th><th>Month</th><th>Spend</th><th>Leads</th></tr>
            </thead>
            <tbody>
              {report.campaignHistory.flatMap((campaign) =>
                campaign.months.map((month) => (
                  <tr key={campaign.name + month.month}>
                    <td>{campaign.name}</td>
                    <td>{month.month}</td>
                    <td>{money(month.spend, report.currency)}</td>
                    <td>{month.leads}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        ) : null}
      </section>

      <section className="section">
        <h2>Lead sources, last 30 days</h2>
        <div className="kpi-row">
          <div className="kpi"><span className="kicker">Leads</span><b>{report.leadSources.leads}</b></div>
          <div className="kpi"><span className="kicker">Instant form</span><b>{report.leadSources.form}</b></div>
          <div className="kpi"><span className="kicker">Website</span><b>{report.leadSources.website}</b></div>
          <div className="kpi"><span className="kicker">Messaging starts</span><b>{report.leadSources.messaging}</b></div>
        </div>
      </section>
    </>
  );
}
