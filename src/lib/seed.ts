import { sql } from "./db";
import { syncMeta } from "./meta-sync";
import { seedFromLocalSnapshots, syncNotionLive, wipeSampleData } from "./store";

const live = globalThis as unknown as { liveDataSync?: Promise<void> };

export async function seedIfEmpty(): Promise<void> {
  await wipeSampleData();
  const accounts = await sql<{ n: string }>("select count(*)::text as n from ad_accounts");
  const clients = await sql<{ n: string }>("select count(*)::text as n from clients");
  if (Number(accounts[0]?.n ?? 0) === 0 || Number(clients[0]?.n ?? 0) === 0) {
    await seedFromLocalSnapshots();
  }
  if (process.env.NOTION_TOKEN?.trim()) {
    const notion = await sql<{ value: string }>("select value from app_meta where key = 'notion_live_synced'");
    if (!notion[0]) {
      try {
        await syncNotionLive();
        await sql(
          `insert into app_meta (key, value) values ('notion_live_synced', $1)
           on conflict (key) do update set value = excluded.value`,
          [new Date().toISOString()],
        );
      } catch {
        // Keep snapshot Notion context if live sync is unavailable.
      }
    }
  }
}

export async function ensureLiveData(): Promise<void> {
  live.liveDataSync ??= runLiveData().finally(() => {
    live.liveDataSync = undefined;
  });
  await live.liveDataSync;
}

async function runLiveData(): Promise<void> {
  await seedIfEmpty();
  if (!process.env.META_ACCESS_TOKEN?.trim()) return;

  const insights = await sql<{ n: string }>("select count(*)::text as n from insight_daily");
  const last = await sql<{ finished_at: string | Date | null }>(
    "select finished_at from sync_runs where source = 'meta' and status = 'ok' order by started_at desc limit 1",
  );
  const lastAt = last[0]?.finished_at ? new Date(last[0].finished_at).getTime() : 0;
  const fresh = Date.now() - lastAt < 20 * 60 * 60 * 1000;
  if (Number(insights[0]?.n ?? 0) > 0 && fresh) return;

  await syncMeta(lastAt ? "cron" : "manual");
}
