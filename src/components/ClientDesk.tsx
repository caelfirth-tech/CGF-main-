"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cplLabel, money } from "@/lib/format";
import { plainText } from "@/lib/names";
import { lifecycleLabel } from "@/lib/lifecycle";
import type { getClientQuick } from "@/lib/board";

type Desk = NonNullable<Awaited<ReturnType<typeof getClientQuick>>>;

export function ClientDesk({ data, compact }: { data: Desk; compact?: boolean }) {
  const client = data.client;
  const term = client.term;
  return (
    <div className="client-desk">
      <section className="section">
        <h2>Term and timeline</h2>
        <p className="note">{term.termLabel} · Notion stage {client.stage} · {client.deskGroup}</p>
        <div className="term-grid">
          <div><span className="kicker">Start</span><b>{term.start ?? "Not started"}</b></div>
          <div><span className="kicker">End</span><b>{term.end ?? (term.ongoing ? "Ongoing" : "Not recorded")}</b></div>
          <div><span className="kicker">Progress</span><b>{term.start ? term.dayLabel : "Not started"}</b></div>
          <div><span className="kicker">Days</span><b>{term.start ? term.daysLeftLabel : "Not started"}</b></div>
          <div><span className="kicker">Through term</span><b>{term.percent == null ? (term.ongoing ? "Ongoing" : "Not recorded") : `${term.percent}%`}</b></div>
          <div><span className="kicker">Ads launched</span><b>{client.adsLaunchedLabel === "Not yet" ? "Ads have not launched" : client.adsLaunchedLabel}</b></div>
          <div><span className="kicker">Deal type</span><b>{client.dealType}</b></div>
          <div><span className="kicker">Last paid</span><b>{client.lastPaid ?? "Last paid date is not recorded"}</b></div>
        </div>
        {term.percent != null ? <div className="term-bar"><i style={{ width: `${term.percent}%` }} /></div> : null}
        <p className="note">{term.startNote}{term.endNote !== term.startNote ? ` ${term.endNote}` : ""}</p>
      </section>

      <section className="section">
        <h2>Health breakdown</h2>
        <p><span className={`health-meter ${client.health}`}><b>{client.score}</b></span> · {client.nextAction}</p>
        <div className="driver-row">
          {client.drivers.map((driver) => <span key={driver.label} className={`pill ${driver.tone}`}>{driver.label}</span>)}
        </div>
      </section>

      <section className="section">
        <h2>Ads and leads</h2>
        {data.windows.length === 0 ? <p className="note">No matched ad account for this client.</p> : (
          <table>
            <thead><tr><th>Window</th><th>Spend</th><th>Leads</th><th>CPL</th></tr></thead>
            <tbody>
              {data.windows.map((window) => (
                <tr key={window.label}>
                  <td>{window.label}</td>
                  <td>{money(window.spend, data.currency)}</td>
                  <td>{window.leads}</td>
                  <td className={`cpl ${window.label === "7 days" ? data.health : ""}`}>{cplLabel(window.spend, window.leads, data.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="section">
        <h2>WhatsApp conversation</h2>
        {data.sourceNotes.whatsapp && data.conversation.length === 0 ? <p className="note">{data.sourceNotes.whatsapp}</p> : null}
        {data.conversation.length === 0 ? (
          <p className="note">{data.whatsapp?.lastMessage ? `Only the latest message is stored: ${data.whatsapp.lastMessage}` : "No WhatsApp conversation is stored for this client."}</p>
        ) : data.conversation.map((message) => (
          <div className="plain-row" key={message.id}>
            <div>
              <strong>{message.side === "cgf" ? "CGF" : "Client"} · {message.sender}</strong>
              <div className="note">{message.body || "No text"}</div>
            </div>
            <span className="note">{message.sentAt ? message.sentAt.replace("T", " ").slice(0, 16) : "Time not recorded"}</span>
          </div>
        ))}
        {data.whatsapp?.waiting ? <span className="pill warn">We owe a reply</span> : null}
        <p className="note">WhatsApp is read-only here.</p>
      </section>

      <section className="section">
        <h2>Tasks</h2>
        {data.sourceNotes.notion && data.tasks.length === 0 ? <p className="note">{data.sourceNotes.notion}</p> : null}
        {data.tasks.length === 0 ? <p className="note">No Notion tasks matched to this client.</p> : data.tasks.map((task) => (
          <div className="plain-row" key={task.id}>
            <strong>{task.title}</strong>
            <span className="note">{[task.status ?? "No status", task.assignee ?? "Unassigned", task.dueDate ? `Due ${task.dueDate}` : "No due date"].join(" · ")}</span>
          </div>
        ))}
      </section>

      <section className="section">
        <h2>Tickets</h2>
        {data.tickets.length === 0 ? <p className="note">No app tickets for this client.</p> : data.tickets.map((ticket) => (
          <div className="plain-row" key={ticket.id}>
            <strong>{ticket.title}</strong>
            <span className="note">{ticket.status}{ticket.detail ? ` · ${ticket.detail}` : ""}</span>
          </div>
        ))}
        <TicketBox slug={client.slug} />
      </section>

      <section className="section">
        <h2>Meetings</h2>
        {data.sourceNotes.fathom && data.meetings.length === 0 ? <p className="note">{data.sourceNotes.fathom}</p> : null}
        {data.meetings.length === 0 ? <p className="note">No Fathom call matched to this client.</p> : data.meetings.map((meeting) => (
          <div className="plain-row" key={meeting.id}>
            <div>
              <strong>{meeting.title ?? "Meeting"}</strong>
              <div className="note">{meeting.summary ?? "No notes loaded"}</div>
            </div>
            <span className="note">{meeting.startedAt ? meeting.startedAt.slice(0, 10) : "Date not recorded"}</span>
          </div>
        ))}
        {data.sourceNotes.highlevel ? <p className="note">{data.sourceNotes.highlevel}</p> : null}
      </section>

      <section className="section">
        <h2>Content Flow</h2>
        {data.flow.length === 0 ? <p className="note">No Content Flow items matched to this client.</p> : data.flow.map((item) => (
          <div className="plain-row" key={item.id}>
            <strong>{item.title}</strong>
            <span className="note">{[item.status ?? "No status", item.priority].filter(Boolean).join(" · ")}</span>
          </div>
        ))}
      </section>

      <section className="section">
        <h2>Notion context and app notes</h2>
        <p className="note">{data.hub?.trade ? plainText(data.hub.trade) : "Trade not set"} · {data.hub?.offer ? plainText(data.hub.offer) : "Offer not set"}</p>
        <p className="note">{data.hub?.service_area ? plainText(data.hub.service_area) : "Service area not set"}</p>
        <p className="note">{data.hub?.checkin_notes ? plainText(data.hub.checkin_notes) : "No check-in notes yet."}</p>
        {data.hub?.notion_url ? <p style={{ marginTop: 8 }}><a href={data.hub.notion_url} target="_blank" rel="noreferrer">Open in Notion</a></p> : null}
        {data.notes.length === 0 ? <p className="note">No app notes yet.</p> : data.notes.map((note) => (
          <div className="plain-row" key={note.id}>{note.body}</div>
        ))}
        <NoteBox slug={client.slug} />
      </section>

      <section className="section payment-block">
        <h2>Payment</h2>
        <div className="cash-line">
          <span>Paid {client.paid == null ? "not recorded" : money(client.paid, "CAD")}</span>
          <span>Owed {client.owed}</span>
        </div>
        {client.paid != null && client.owedAmount != null ? (
          <div className="cash-bar"><i style={{ width: `${cashShare(client.paid, client.owedAmount)}%` }} /></div>
        ) : <p className="note">Paid and owed are not both recorded, so there is no cash bar.</p>}
        <p className="note">{client.billingStatusLabel}. Last paid {client.lastPaid ?? "is not recorded"}. Renewal {client.renewalDate ?? "is not recorded"}. Upsell {client.upsell}.</p>
        <p className="note">{client.paidNote}</p>
        {client.payments.length === 0 ? <p className="note">No matched Stripe payment is stored for this client.</p> : client.payments.map((payment) => (
          <div className="plain-row" key={payment.id}>
            <strong>{money(payment.amount, payment.currency)}</strong>
            <span className="note">{payment.paidAt ?? "Date not recorded"}</span>
          </div>
        ))}
      </section>

      {compact ? (
        <div className="card-actions">
          <Link className="btn" href={`/clients/${client.slug}`}>Open workspace</Link>
          <Link className="btn" href={`/c/${client.slug}`}>Ad report</Link>
        </div>
      ) : null}
      <p className="note">{lifecycleLabel(client.lifecycle)} · {client.liveLabel}</p>
    </div>
  );
}

function cashShare(paid: number, owed: number): number {
  const total = paid + owed;
  return total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 100;
}

function TicketBox({ slug }: { slug: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  async function save() {
    if (!title.trim()) return;
    await fetch("/api/tickets", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, clientSlug: slug }),
    });
    setTitle("");
    router.refresh();
  }
  return (
    <div className="form-row" style={{ marginTop: 10 }}>
      <input className="input" placeholder="New ticket for this client" value={title} onChange={(event) => setTitle(event.target.value)} />
      <button className="btn" onClick={save}>Add ticket</button>
    </div>
  );
}

function NoteBox({ slug }: { slug: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  async function save() {
    if (!body.trim()) return;
    await fetch(`/api/clients/${slug}/notes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body }),
    });
    setBody("");
    router.refresh();
  }
  return (
    <div className="form-row" style={{ marginTop: 10 }}>
      <input className="input" placeholder="Add an app note" value={body} onChange={(event) => setBody(event.target.value)} />
      <button className="btn" onClick={save}>Save note</button>
    </div>
  );
}
