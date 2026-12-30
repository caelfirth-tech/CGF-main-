import { insertRows, sql, transaction } from "./db";

const GRAPH = "https://graph.facebook.com/v22.0";

type LeadRow = {
  id?: string;
  created_time?: string;
  form_id?: string;
  ad_id?: string;
  campaign_id?: string;
};

type AdLeadPage = {
  id?: string;
  name?: string;
  campaign?: { id?: string; name?: string };
  leads?: { data?: LeadRow[] };
};

/**
 * Stores recent lead records without contact fields.
 * The board only shows created time, client, campaign, ad, and form name.
 */
export async function syncMetaLeads(): Promise<string> {
  const token = process.env.META_ACCESS_TOKEN?.trim() ?? "";
  if (!token) return "META_ACCESS_TOKEN is not configured, so individual leads were not read.";

  const accounts = await sql<{ id: string; meta_account_id: string; client_id: string | null; name: string }>(
    `select a.id, a.meta_account_id, a.client_id, a.name
     from ad_accounts a
     where a.hidden = false and a.client_id is not null`,
  );
  const formNames = new Map<string, string>();
  const stored: Record<string, unknown>[] = [];
  let read = 0;
  let denied: string | null = null;

  for (const account of accounts) {
    if (denied) break;
    try {
      const ads = await graphGet<AdLeadPage>(`/act_${account.meta_account_id}/ads`, {
        fields: "id,name,campaign{id,name},leads.limit(25){id,created_time,form_id,ad_id,campaign_id}",
        limit: "100",
      }, token);
      for (const ad of ads) {
        for (const lead of ad.leads?.data ?? []) {
          if (!lead.id || !lead.created_time) continue;
          read += 1;
          const formName = lead.form_id ? await formNameOf(lead.form_id, token, formNames) : null;
          stored.push({
            id: lead.id,
            created_time: lead.created_time,
            account_id: account.id,
            client_id: account.client_id,
            campaign_name: ad.campaign?.name ?? null,
            ad_name: ad.name ?? null,
            form_name: formName,
          });
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Lead read failed";
      if (/permission|lead/i.test(message)) {
        denied = message;
        break;
      }
    }
  }

  if (stored.length > 0) {
    await transaction(async (query) => {
      await query("delete from meta_leads where created_time < now() - interval '60 days'");
      for (const row of stored) {
        await query("delete from meta_leads where id = $1", [row.id]);
      }
      await insertRows(
        query,
        "meta_leads",
        {
          id: "text",
          created_time: "timestamptz",
          account_id: "text",
          client_id: "text",
          campaign_name: "text",
          ad_name: "text",
          form_name: "text",
        },
        stored,
      );
    });
  }

  const message = denied
    ? `Meta lead records could not be read. ${denied}`
    : read === 0
      ? "Meta returned no recent lead records for the matched ad accounts."
      : `${stored.length} recent Meta leads are stored without contact details.`;
  await sql(
    `insert into app_meta (key, value) values ('meta_leads_message', $1)
     on conflict (key) do update set value = excluded.value`,
    [message],
  );
  return message;
}

async function formNameOf(formId: string, token: string, cache: Map<string, string>): Promise<string | null> {
  const cached = cache.get(formId);
  if (cached) return cached;
  try {
    const url = new URL(`${GRAPH}/${formId}`);
    url.searchParams.set("fields", "name");
    url.searchParams.set("access_token", token);
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
    const body = (await response.json()) as { name?: string };
    if (body.name) cache.set(formId, body.name);
    return body.name ?? null;
  } catch {
    return null;
  }
}

async function graphGet<T>(path: string, params: Record<string, string>, token: string): Promise<T[]> {
  const url = new URL(`${GRAPH}${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  url.searchParams.set("access_token", token);
  const out: T[] = [];
  let next: string | undefined = url.toString();
  let pages = 0;
  while (next && pages < 8) {
    pages += 1;
    const response = await fetch(next, { cache: "no-store", signal: AbortSignal.timeout(45_000) });
    const body = (await response.json()) as { data?: T[]; paging?: { next?: string }; error?: { message?: string } };
    if (!response.ok || body.error) throw new Error(body.error?.message || `Meta lead request failed (${response.status})`);
    out.push(...(body.data ?? []));
    next = body.paging?.next;
  }
  return out;
}
