import { sql } from "./db";
import { refreshAllSources } from "./refresh";
import { seedFromLocalSnapshots, syncNotionLive, wipeSampleData } from "./store";

const live = globalThis as unknown as { liveDataSync?: Promise<void> };

export async function seedIfEmpty(): Promise<void> {
  await wipeSampleData();
  const accounts = await sql<{ n: string }>("select count(*)::text as n from ad_accounts");
  const clients = await sql<{ n: string }>("select count(*)::text as n from clients");
  if (Number(accounts[0]?.n ?? 0) === 0 || Number(clients[0]?.n ?? 0) === 0) {
    await seedFromLocalSnapshots();
  } else {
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
  const last = await sql<{ value: string }>("select value from app_meta where key = 'sources_refreshed_at'");
  const lastAt = last[0]?.value ? new Date(last[0].value).getTime() : 0;
  if (Date.now() - lastAt < 20 * 60 * 60 * 1000) return;
  await refreshAllSources();
  await sql(
    `insert into app_meta (key, value) values ('sources_refreshed_at', $1)
     on conflict (key) do update set value = excluded.value`,
    [new Date().toISOString()],
  );
}
