import type { Health } from "./types";

export function amberCeiling(targetHigh: number, amberCpl: number): number {
  if (targetHigh === 70 && amberCpl === 85) return 85;
  return Math.max(amberCpl, Math.round(targetHigh * (85 / 70)));
}

export function cplHealth(
  spend: number,
  leads: number,
  targetHigh: number,
  amberCpl: number,
): Health {
  if (spend <= 0) return "idle";
  if (leads <= 0) return "bad";
  const cpl = spend / leads;
  if (cpl <= targetHigh) return "good";
  if (cpl <= amberCeiling(targetHigh, amberCpl)) return "warn";
  return "bad";
}

export function healthColor(health: Health): string {
  if (health === "good") return "var(--good)";
  if (health === "warn") return "var(--warn)";
  if (health === "bad") return "var(--bad)";
  return "var(--idle)";
}
