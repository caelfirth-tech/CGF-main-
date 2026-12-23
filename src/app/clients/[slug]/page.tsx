import Link from "next/link";
import { notFound } from "next/navigation";
import { ClientDesk } from "@/components/ClientDesk";
import { PageFrame } from "@/components/PageFrame";
import { getClientQuick } from "@/lib/board";
import { lifecycleLabel } from "@/lib/lifecycle";

export const dynamic = "force-dynamic";

export default async function ClientWorkspacePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getClientQuick(slug);
  if (!data) notFound();
  return (
    <PageFrame path="/clients">
      <div className="page-head">
        <div>
          <h1>{data.client.name}</h1>
          <p className="sub">{lifecycleLabel(data.client.lifecycle)} · Notion {data.client.stage} · {data.client.deskGroup}</p>
        </div>
        <Link className="btn" href={`/c/${data.client.slug}`}>Ad report</Link>
      </div>
      <ClientDesk data={data} />
    </PageFrame>
  );
}
