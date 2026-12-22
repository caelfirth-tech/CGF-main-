import type { Tier } from "./types";

export type TieredAd = {
  id: string;
  name: string;
  campaignId: string;
  campaignName: string;
  spend: number;
  leads: number;
  impressions: number;
  clicks: number;
  share: number;
  tier: Tier;
  cpl: number | null;
  ctr: number | null;
};

export function assignTiers<T extends { spend: number }>(
  ads: T[],
): Array<T & { share: number; tier: Tier }> {
  const total = ads.reduce((sum, ad) => sum + ad.spend, 0);
  const ranked = [...ads].sort((a, b) => b.spend - a.spend);
  let cumulative = 0;
  return ranked.map((ad) => {
    const share = total > 0 ? ad.spend / total : 0;
    let tier: Tier;
    if (total > 0 && cumulative < 0.5 - 1e-9) {
      tier = "Driver";
    } else if (share >= 0.1) {
      tier = "Primary signal";
    } else {
      tier = "Secondary signal";
    }
    cumulative += share;
    return { ...ad, share, tier };
  });
}

export function isConsolidated(adSpends: number[]): boolean {
  const delivering = adSpends.filter((spend) => spend > 0);
  if (delivering.length < 2) return false;
  const total = delivering.reduce((sum, spend) => sum + spend, 0);
  if (total <= 0) return false;
  const top = Math.max(...delivering);
  return top / total >= 0.9;
}
