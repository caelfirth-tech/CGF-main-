"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const POLL_MS = 6000;
const MAX_RUNS = 6;

/** Starts any update that is due, then reloads the page's data as each source lands. */
export function RefreshStatus() {
  const router = useRouter();
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    let lastUpdated: string | null | undefined;
    let runs = 0;

    async function check() {
      try {
        const response = await fetch("/api/refresh");
        if (!response.ok || stopped) return;
        const state = (await response.json()) as { running: boolean; due: boolean; updated: string | null };
        if (stopped) return;
        if (lastUpdated !== undefined && lastUpdated !== state.updated) router.refresh();
        lastUpdated = state.updated;
        const start = state.due && !state.running && runs < MAX_RUNS;
        if (start) {
          runs += 1;
          void fetch("/api/refresh", { method: "POST" }).catch(() => undefined);
        }
        setUpdating(state.running || start);
        if (state.running || start) timer = window.setTimeout(check, POLL_MS);
      } catch {
        if (!stopped) timer = window.setTimeout(check, POLL_MS);
      }
    }

    void check();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [router]);

  return updating ? (
    <div className="banner" role="status">
      Updating from your connected sources. New numbers appear here as they arrive.
    </div>
  ) : null;
}
