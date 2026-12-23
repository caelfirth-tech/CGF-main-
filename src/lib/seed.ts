import { sql } from "./db";
import { seedFromLocalSnapshots, syncNotionLive, wipeSampleData } from "./store";

export async function seedIfEmpty(): Promise<void> {
  await wipeSampleData();
  const accounts = await sql<{ n: string }>("select count(*)::text as n from ad_accounts");
  if (Number(accounts[0]?.n ?? 0) === 0) {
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
