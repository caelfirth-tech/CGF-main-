import { PageFrame } from "@/components/PageFrame";
import { TrendsView } from "@/components/TrendsView";
import { getTrendBoard } from "@/lib/board";

export const dynamic = "force-dynamic";

export default async function TrendsPage() {
  const board = await getTrendBoard();
  return (
    <PageFrame path="/trends">
      <div className="page-head">
        <div>
          <h1>Trends</h1>
          <p className="sub">Month-by-month and week-by-week spend, leads, and CPL for matched clients. CAD and USD stay separate. Each window is compared with the one before it.</p>
        </div>
      </div>
      <TrendsView blocks={board.blocks} />
    </PageFrame>
  );
}
