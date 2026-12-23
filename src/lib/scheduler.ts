import { slotDueNow } from "./schedule";

const SLOT_KEY = "sync_slot";

/** Runs while this server process is awake. A team-only app cannot be reached by an outside cron. */
export function startSyncScheduler(): void {
  const globalState = globalThis as unknown as { cgfSyncScheduler?: boolean };
  if (globalState.cgfSyncScheduler) return;
  globalState.cgfSyncScheduler = true;

  const tick = async () => {
    const slot = slotDueNow();
    if (!slot) return;
    const stamp = `${new Date().toISOString().slice(0, 10)}:${slot}`;
    const { sql } = await import(/* webpackIgnore: true */ "./db");
    const { runRefresh } = await import(/* webpackIgnore: true */ "./refresh");
    const previous = await sql<{ value: string }>("select value from app_meta where key = $1", [SLOT_KEY]);
    if (previous[0]?.value === stamp) return;
    const result = await runRefresh();
    if (result.started) {
      await sql(
        `insert into app_meta (key, value) values ($1, $2)
         on conflict (key) do update set value = excluded.value`,
        [SLOT_KEY, stamp],
      );
    }
  };

  void tick().catch(() => undefined);
  setInterval(() => {
    void tick().catch(() => undefined);
  }, 60_000);
}
