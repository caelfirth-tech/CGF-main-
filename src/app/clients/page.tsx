import { ClientBoard } from "@/components/ClientBoard";
import { PageFrame } from "@/components/PageFrame";
import { getClientBoard } from "@/lib/board";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const board = await getClientBoard();
  return (
    <PageFrame path="/clients">
      <div className="page-head">
        <div>
          <h1>Clients and cash</h1>
          <p className="sub">Each client’s term, ads, WhatsApp, tasks, and payment. Notion stage stays on the card. Company totals stay on the executive page.</p>
        </div>
      </div>
      {board.rows.length === 0 ? <p className="note">The client list has not loaded from Notion yet.</p> : <ClientBoard tiles={board.tiles} groups={board.groups} />}
    </PageFrame>
  );
}
