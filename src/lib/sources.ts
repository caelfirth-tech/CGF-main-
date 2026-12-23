export type SourceId =
  | "meta"
  | "notion"
  | "sheets"
  | "whatsapp"
  | "fathom"
  | "highlevel"
  | "calendar"
  | "drive"
  | "slack"
  | "clickup"
  | "stripe"
  | "quickbooks";

export type SourceState = {
  id: SourceId;
  label: string;
  connected: boolean;
  secretNames: string[];
};

function has(name: string): boolean {
  return Boolean(process.env[name]?.trim());
}

export function listSourceStates(): SourceState[] {
  return [
    { id: "meta", label: "Meta Marketing API", connected: has("META_ACCESS_TOKEN"), secretNames: ["META_ACCESS_TOKEN"] },
    { id: "notion", label: "Notion", connected: has("NOTION_TOKEN"), secretNames: ["NOTION_TOKEN"] },
    {
      id: "sheets",
      label: "Google Stat Sheets",
      connected: has("GOOGLE_SERVICE_ACCOUNT_JSON"),
      secretNames: ["GOOGLE_SERVICE_ACCOUNT_JSON"],
    },
    { id: "whatsapp", label: "WhatsApp via 2Chat", connected: has("TWOCHAT_API_KEY"), secretNames: ["TWOCHAT_API_KEY"] },
    { id: "fathom", label: "Fathom", connected: has("FATHOM_API_KEY"), secretNames: ["FATHOM_API_KEY"] },
    { id: "highlevel", label: "HighLevel", connected: has("HIGHLEVEL_API_KEY"), secretNames: ["HIGHLEVEL_API_KEY"] },
    {
      id: "calendar",
      label: "Google Calendar",
      connected: has("GOOGLE_SERVICE_ACCOUNT_JSON"),
      secretNames: ["GOOGLE_SERVICE_ACCOUNT_JSON"],
    },
    {
      id: "drive",
      label: "Google Drive",
      connected: has("GOOGLE_SERVICE_ACCOUNT_JSON"),
      secretNames: ["GOOGLE_SERVICE_ACCOUNT_JSON"],
    },
    { id: "slack", label: "Slack", connected: has("SLACK_BOT_TOKEN"), secretNames: ["SLACK_BOT_TOKEN"] },
    { id: "clickup", label: "ClickUp", connected: has("CLICKUP_API_TOKEN"), secretNames: ["CLICKUP_API_TOKEN"] },
    { id: "stripe", label: "Stripe", connected: has("STRIPE_SECRET_KEY"), secretNames: ["STRIPE_SECRET_KEY"] },
    {
      id: "quickbooks",
      label: "QuickBooks",
      connected:
        has("QUICKBOOKS_CLIENT_ID") &&
        has("QUICKBOOKS_CLIENT_SECRET") &&
        has("QUICKBOOKS_REFRESH_TOKEN") &&
        has("QUICKBOOKS_REALM_ID"),
      secretNames: [
        "QUICKBOOKS_CLIENT_ID",
        "QUICKBOOKS_CLIENT_SECRET",
        "QUICKBOOKS_REFRESH_TOKEN",
        "QUICKBOOKS_REALM_ID",
      ],
    },
  ];
}

export function sourceConnected(id: SourceId): boolean {
  return listSourceStates().find((source) => source.id === id)?.connected ?? false;
}
