import { timingSafeEqual } from "node:crypto";

export function secretsMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return (request.headers.get("x-ingest-secret") ?? request.headers.get("x-cron-secret") ?? "").trim();
}

export function ingestAuthorized(request: Request): boolean {
  const expected = process.env.CGF_REPORTS_INGEST_SECRET?.trim() ?? "";
  return secretsMatch(bearerToken(request), expected);
}

export function cronAuthorized(request: Request): boolean {
  const provided = bearerToken(request);
  const cron = process.env.CRON_SECRET?.trim() ?? "";
  const ingest = process.env.CGF_REPORTS_INGEST_SECRET?.trim() ?? "";
  return secretsMatch(provided, cron) || secretsMatch(provided, ingest);
}
