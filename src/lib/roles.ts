import { headers } from "next/headers";
import { getIdentity, requireIdentity, type VerifiedIdentity } from "../../cursor/identity";

export type AppRole = "executive" | "csm";

export type SessionViewer = {
  name: string;
  email: string;
  role: AppRole;
  simulated: boolean;
};

const EXECUTIVE_EMAILS = new Set(
  ["caelfirth@cgfmediaco.com", ...(process.env.EXECUTIVE_EMAILS ?? "").split(",")]
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean),
);

export function roleFromIdentity(identity: VerifiedIdentity): AppRole {
  const email = identity.email.trim().toLowerCase();
  return email && EXECUTIVE_EMAILS.has(email) ? "executive" : "csm";
}

export function viewerFromIdentity(identity: VerifiedIdentity): SessionViewer {
  const label = identity.name.trim() || identity.email.trim() || (identity.kind === "key" ? "API key" : "Signed in");
  return {
    name: label,
    email: identity.email,
    role: roleFromIdentity(identity),
    simulated: identity.simulated,
  };
}

export async function getSession(): Promise<SessionViewer | null> {
  const identity = await getIdentity(await headers());
  if (!identity.verified) return null;
  return viewerFromIdentity(identity);
}

export async function requireSession(): Promise<SessionViewer> {
  const session = await getSession();
  if (!session) {
    throw new Error("Sign in required");
  }
  return session;
}

export async function requireApiSession(request: Request): Promise<SessionViewer | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  return viewerFromIdentity(identity);
}

export function isExecutive(session: SessionViewer | null): boolean {
  return session?.role === "executive";
}
