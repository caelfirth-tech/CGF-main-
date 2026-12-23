import { AppShell } from "@/components/AppShell";
import { AccountsView } from "@/components/AccountsView";
import { getAccountsPage } from "@/lib/queries";
import { getSession } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  const viewer = await getSession();
  const data = await getAccountsPage();
  return (
    <AppShell viewer={viewer} path="/accounts">
      <AccountsView clients={data.clients} accounts={data.accounts} />
    </AppShell>
  );
}
