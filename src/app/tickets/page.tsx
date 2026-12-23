import { PageFrame } from "@/components/PageFrame";
import { TicketForm } from "@/components/TicketForm";
import { getTickets } from "@/lib/os-data";

export const dynamic = "force-dynamic";

export default async function TicketsPage() {
  const tickets = await getTickets();
  return (
    <PageFrame path="/tickets">
      <div className="page-head">
        <div>
          <h1>Tickets</h1>
          <p className="sub">App-owned tickets. These stay in the app database and are not written to Notion or ClickUp.</p>
        </div>
      </div>
      <TicketForm />
      <div className="plain-list" style={{ marginTop: 16 }}>
        {tickets.map((ticket) => (
          <div className="plain-row" key={ticket.id}>
            <div>
              <strong>{ticket.title}</strong>
              <div className="note">{ticket.status}{ticket.detail ? ` · ${ticket.detail}` : ""}</div>
            </div>
          </div>
        ))}
      </div>
    </PageFrame>
  );
}
