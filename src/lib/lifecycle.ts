export type Lifecycle = "active" | "onboarding" | "paused" | "churned" | "unmatched";

export function lifecycleFromHub(stage: string | null | undefined, status: string | null | undefined): Lifecycle {
  const stageValue = (stage ?? "").trim();
  const statusValue = (status ?? "").trim();
  if (stageValue === "Churned" || statusValue === "Inactive") return "churned";
  if (stageValue === "Paused" || statusValue === "Paused") return "paused";
  if (stageValue === "Kick Off" || statusValue === "Not started") return "onboarding";
  if (statusValue === "Active" || stageValue === "First Term" || stageValue === "Renewed") return "active";
  return "onboarding";
}

export function lifecycleLabel(lifecycle: string): string {
  if (lifecycle === "active") return "Active";
  if (lifecycle === "onboarding") return "Onboarding";
  if (lifecycle === "paused") return "Paused";
  if (lifecycle === "churned") return "Churned";
  return "Unmatched";
}
