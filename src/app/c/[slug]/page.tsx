import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ClientReportView } from "@/components/ClientReportView";
import { getClientReport } from "@/lib/queries";
import { getViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export default async function ClientPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const viewer = await getViewer();
  const report = await getClientReport(slug);
  if (!report) notFound();
  return (
    <AppShell viewer={viewer} path="/reports">
      <ClientReportView report={report} />
    </AppShell>
  );
}
