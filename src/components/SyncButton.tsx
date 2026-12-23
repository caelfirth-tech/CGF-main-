"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function SyncButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 5000);
    return () => window.clearTimeout(timer);
  }, [message]);

  async function sync() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/sync", { method: "POST" });
      const body = (await response.json()) as { message?: string };
      setMessage(body.message || (response.ok ? "Synced" : "Sync failed"));
      router.refresh();
    } catch {
      setMessage("Sync failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="btn primary" onClick={sync} disabled={busy}>
        {busy ? "Syncing…" : "Sync Meta"}
      </button>
      {message ? <div className="toast">{message}</div> : null}
    </>
  );
}
