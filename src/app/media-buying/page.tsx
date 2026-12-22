import { AppShell } from "@/components/AppShell";
import { MediaBuyingView } from "@/components/MediaBuyingView";
import { getMediaBoard } from "@/lib/queries";
import { getViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export default async function MediaBuyingPage() {
  const viewer = await getViewer();
  const board = await getMediaBoard();
  return (
    <AppShell viewer={viewer} path="/media-buying">
      <MediaBuyingView actNow={board.actNow} items={board.items} />
    </AppShell>
  );
}
