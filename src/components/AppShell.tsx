import Link from "next/link";
import type { Viewer } from "@/lib/viewer";

const LINKS = [
  { href: "/reports", label: "Client reports", icon: "▦" },
  { href: "/media-buying", label: "Media buying", icon: "◎" },
  { href: "/accounts", label: "Accounts and targets", icon: "⚙" },
];

export function AppShell({
  viewer,
  path,
  children,
}: {
  viewer: Viewer | null;
  path: string;
  children: React.ReactNode;
}) {
  const initial = (viewer?.name || "?").slice(0, 1).toUpperCase();
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="badge">M</span>
          <span>CGF Client Reports</span>
        </div>
        <nav className="nav">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className={path.startsWith(link.href) ? "active" : ""}>
              <span>{link.icon}</span>
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-user">
          <span className="avatar">{initial}</span>
          <span>
            {viewer?.name || "Signed out"}
            <small>{viewer?.email || "Sign in to open reports"}</small>
          </span>
        </div>
      </aside>
      <div className="main">{children}</div>
    </div>
  );
}
