import { sql } from "./db";
import { seedFromLocalSnapshots, wipeSampleData } from "./store";

const live = globalThis as unknown as { localSeed?: Promise<void> };

/** Live sources are pulled by /api/refresh, never here, so a page load never waits on an outside API. */
export async function ensureSeeded(): Promise<void> {
  live.localSeed ??= seedOnce().catch((error: unknown) => {
    live.localSeed = undefined;
    throw error;
  });
  await live.localSeed;
}

async function seedOnce(): Promise<void> {
  await wipeSampleData();
  const notion = await sql<{ value: string }>("select value from app_meta where key = 'notion_source'");
  if (notion[0]?.value === "live") return;
  await seedFromLocalSnapshots();
}
