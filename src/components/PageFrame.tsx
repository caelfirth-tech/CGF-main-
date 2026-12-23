import { AppShell } from "@/components/AppShell";
import { getSession } from "@/lib/roles";

export async function PageFrame({
  path,
  children,
}: {
  path: string;
  children: React.ReactNode;
}) {
  const viewer = await getSession();
  return (
    <AppShell viewer={viewer} path={path}>
      {children}
    </AppShell>
  );
}
