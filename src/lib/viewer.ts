import { headers } from "next/headers";
import { getIdentity, type VerifiedIdentity } from "../../cursor/identity";

export type Viewer = {
  name: string;
  email: string;
  simulated: boolean;
};

export async function getViewer(): Promise<Viewer | null> {
  const identity = await getIdentity(await headers());
  if (!identity.verified) return null;
  return viewerFromIdentity(identity);
}

export function viewerFromIdentity(identity: VerifiedIdentity): Viewer {
  const label = identity.name.trim() || identity.email.trim() || (identity.kind === "key" ? "API key" : "Signed in");
  return {
    name: label,
    email: identity.email,
    simulated: identity.simulated,
  };
}

export function requireApiIdentity(request: Request) {
  return import("../../cursor/identity").then(({ requireIdentity }) => requireIdentity(request));
}
