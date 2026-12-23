"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { money } from "@/lib/format";
import type { ClientRow } from "@/lib/types";

type Account = {
  id: string;
  metaAccountId: string;
  name: string;
  displayName: string | null;
  currency: string;
  timezone: string;
  shownAs: string;
  hidden: boolean;
  spend30: number;
  clientName: string;
  clientSlug: string;
};

export function AccountsView({ clients, accounts }: { clients: ClientRow[]; accounts: Account[] }) {
  const router = useRouter();
  const [notice, setNotice] = useState("");

  async function saveClient(slug: string, stage: string, target: string) {
    await fetch(`/api/clients/${slug}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ stage, cplTargetHigh: Number(target) }),
    });
    setNotice("Saved client target.");
    router.refresh();
  }

  async function saveAccount(id: string, patch: Record<string, unknown>) {
    await fetch(`/api/accounts/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    });
    setNotice("Saved ad account.");
    router.refresh();
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Accounts and targets</h1>
          <p className="sub">Edit CPL targets and stages, and map each Meta ad account to a client.</p>
        </div>
      </div>
      {notice ? <div className="banner">{notice}</div> : null}

      <section className="section">
        <h2>Client targets</h2>
        <div className="plain-list">
          {clients.map((client) => (
            <ClientEditor key={client.id} client={client} onSave={saveClient} />
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Ad accounts</h2>
        <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Ad account</th>
              <th>Shown as</th>
              <th>30d spend</th>
              <th>Currency / timezone</th>
              <th>Client</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((account) => (
              <AccountEditor key={account.id} account={account} clients={clients} onSave={saveAccount} />
            ))}
          </tbody>
        </table>
        </div>
      </section>
    </>
  );
}

function ClientEditor({
  client,
  onSave,
}: {
  client: ClientRow;
  onSave: (slug: string, stage: string, target: string) => Promise<void>;
}) {
  const [stage, setStage] = useState(client.stage);
  const [target, setTarget] = useState(String(client.cplTargetHigh));
  const [saved, setSaved] = useState(false);
  return (
    <div className="plain-row">
      <div>
        <strong>{client.name}</strong>
        <div className="note">
          Green at or under ${client.cplTargetHigh}. Amber through ${Math.max(client.amberCpl, Math.round(client.cplTargetHigh * 85 / 70))}.
        </div>
      </div>
      <div className="form-row">
        <select className="select" value={stage} onChange={(event) => setStage(event.target.value)}>
          {["Kick Off", "First Term", "Renewed", "Paused", "Churned"].map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        <input className="input" value={target} onChange={(event) => setTarget(event.target.value)} style={{ width: 80 }} />
        <button
          className="btn"
          onClick={async () => {
            await onSave(client.slug, stage, target);
            setSaved(true);
          }}
        >
          Save
        </button>
        {saved ? <span className="note">Saved</span> : null}
      </div>
    </div>
  );
}

function AccountEditor({
  account,
  clients,
  onSave,
}: {
  account: Account;
  clients: ClientRow[];
  onSave: (id: string, patch: Record<string, unknown>) => Promise<void>;
}) {
  const [shownAs, setShownAs] = useState(account.shownAs);
  const [name, setName] = useState(account.displayName ?? account.name);
  const [clientSlug, setClientSlug] = useState(account.clientSlug);
  return (
    <tr>
      <td>
        <input className="input" value={name} onChange={(event) => setName(event.target.value)} />
        <div className="note">{account.metaAccountId}</div>
      </td>
      <td>
        <select className="select" value={shownAs} onChange={(event) => setShownAs(event.target.value)}>
          <option value="auto">auto</option>
          <option value="manual">manual</option>
          <option value="hidden">hidden</option>
        </select>
      </td>
      <td>{money(account.spend30, account.currency)}</td>
      <td>{account.currency} · {account.timezone}</td>
      <td>
        <select className="select" value={clientSlug} onChange={(event) => setClientSlug(event.target.value)}>
          <option value="">Unmapped</option>
          {clients.map((client) => (
            <option key={client.slug} value={client.slug}>{client.name}</option>
          ))}
        </select>
      </td>
      <td>
        <div className="form-row">
          <button
            className="btn"
            onClick={() =>
              onSave(account.id, {
                shownAs,
                displayName: name,
                clientSlug: clientSlug || null,
                hidden: shownAs === "hidden",
              })
            }
          >
            Save
          </button>
          <button className="btn" onClick={() => { setShownAs("hidden"); onSave(account.id, { shownAs: "hidden", hidden: true }); }}>Hide</button>
          <button className="btn" onClick={() => { setShownAs("auto"); setName(account.name); onSave(account.id, { reset: true }); }}>Reset</button>
        </div>
      </td>
    </tr>
  );
}
