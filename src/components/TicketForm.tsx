"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function TicketForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");

  async function save() {
    if (!title.trim()) return;
    await fetch("/api/tickets", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, detail }),
    });
    setTitle("");
    setDetail("");
    router.refresh();
  }

  return (
    <div className="form-row">
      <input className="input" placeholder="Ticket title" value={title} onChange={(event) => setTitle(event.target.value)} />
      <input className="input" placeholder="Detail" value={detail} onChange={(event) => setDetail(event.target.value)} />
      <button className="btn primary" onClick={save}>Add ticket</button>
    </div>
  );
}
