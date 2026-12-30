"use client";

import { useEffect, useState } from "react";
import { ClientDesk } from "@/components/ClientDesk";
import { lifecycleLabel } from "@/lib/lifecycle";
import type { getClientQuick } from "@/lib/board";

type QuickPayload = NonNullable<Awaited<ReturnType<typeof getClientQuick>>>;

export function QuickView({ slug, onClose }: { slug: string; onClose: () => void }) {
  const [data, setData] = useState<QuickPayload | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stopped = false;
    setData(null);
    setError("");
    fetch(`/api/clients/${slug}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Quick view could not be loaded.");
        return (await response.json()) as QuickPayload;
      })
      .then((payload) => {
        if (!stopped) setData(payload);
      })
      .catch((reason: unknown) => {
        if (!stopped) setError(reason instanceof Error ? reason.message : "Quick view could not be loaded.");
      });
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      stopped = true;
      window.removeEventListener("keydown", onKey);
    };
  }, [slug, onClose]);

  return (
    <>
      <button className="drawer-backdrop" aria-label="Close quick view" onClick={onClose} />
      <aside className="drawer drawer-wide" aria-label="Client quick view">
        <div className="page-head">
          <div>
            <h2>{data?.client.name ?? "Client"}</h2>
            <p className="meta">{data ? `${lifecycleLabel(data.client.lifecycle)} · Notion ${data.client.stage} · ${data.client.deskGroup}` : "Loading"}</p>
          </div>
          <button className="btn ghost" onClick={onClose}>Close</button>
        </div>
        {error ? <p className="note">{error}</p> : null}
        {!data && !error ? <p className="note">Loading this client.</p> : null}
        {data ? <ClientDesk data={data} compact /> : null}
      </aside>
    </>
  );
}
