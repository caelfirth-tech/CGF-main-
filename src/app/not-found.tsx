import Link from "next/link";

export default function NotFound() {
  return (
    <main className="main">
      <h1>Report not found</h1>
      <p className="sub">That client is not in the current roster.</p>
      <Link className="btn" href="/reports">Back to client reports</Link>
    </main>
  );
}
