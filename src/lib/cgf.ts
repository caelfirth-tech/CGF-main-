/** CGF campaigns are named like "Client | Offer | Res or Com | CGF mm-dd-yy". */
export function campaignNameIsCgf(name: string | null | undefined): boolean {
  return /\bCGF\b/i.test(name ?? "");
}
