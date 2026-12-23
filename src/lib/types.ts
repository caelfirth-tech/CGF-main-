export type Stage = "Kick Off" | "First Term" | "Renewed" | "Paused" | "Churned" | string;
export type Health = "good" | "warn" | "bad" | "idle";
export type Tier = "Driver" | "Primary signal" | "Secondary signal";
export type ShownAs = "auto" | "manual" | "hidden";
export type Lifecycle = "active" | "onboarding" | "paused" | "churned" | "unmatched";

export type WindowKey = "max" | "30d" | "14d" | "7d" | "yesterday";

export type WindowMetrics = {
  key: WindowKey;
  label: string;
  start: string;
  end: string;
  spend: number;
  leads: number;
  leadsForm: number;
  leadsWebsite: number;
  messagingStarts: number;
  impressions: number;
  clicks: number;
  cpl: number | null;
  ctr: number | null;
};

export type ClientRow = {
  id: string;
  slug: string;
  name: string;
  stage: string;
  cplTargetLow: number;
  cplTargetHigh: number;
  amberCpl: number;
  lifecycle: Lifecycle;
  hubStatus: string | null;
  defcon: string | null;
  trade: string | null;
  offer: string | null;
  serviceArea: string | null;
  adSpendDay: string | null;
  adPerformance: string | null;
  cashCollected: number | null;
  billingStatus: string | null;
  notionUrl: string | null;
  statSheetUrl: string | null;
  metaTrackerUrl: string | null;
  checkinNotes: string | null;
  checkinAt: string | null;
  checkinStatus: string | null;
  clientCode: string | null;
  launchDate: string | null;
};

export type AccountRow = {
  id: string;
  clientId: string | null;
  metaAccountId: string;
  name: string;
  displayName: string | null;
  currency: string;
  timezone: string;
  shownAs: ShownAs;
  hidden: boolean;
};

export type CampaignRow = {
  id: string;
  accountId: string;
  metaCampaignId: string;
  name: string;
  status: string;
  objective: string | null;
};

export type AdRow = {
  id: string;
  campaignId: string;
  accountId: string;
  metaAdId: string;
  name: string;
  status: string;
};

export type DailyRow = {
  date: string;
  grain: string;
  entityId: string;
  accountId: string;
  campaignId: string | null;
  adId: string | null;
  spend: number;
  impressions: number;
  clicks: number;
  leadsForm: number;
  leadsWebsite: number;
  messagingStarts: number;
};

export type SyncInfo = {
  lastSyncedAt: string | null;
  windowEnd: string | null;
  source: "meta" | "notion" | "snapshot" | "ingest" | null;
  status: string | null;
  message: string | null;
  tokenConfigured: boolean;
  notionConfigured: boolean;
  accountCount: number;
  matchedCount: number;
  metaConnected: boolean;
};
