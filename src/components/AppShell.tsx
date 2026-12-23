import Link from "next/link";
import { RefreshStatus } from "@/components/RefreshStatus";
import type { SessionViewer } from "@/lib/roles";

const GROUPS = [
  {
    label: "Work",
    links: [
      { href: "/", label: "Overview" },
      { href: "/clients", label: "Clients and cash" },
      { href: "/leads", label: "Leads" },
      { href: "/trends", label: "Trends" },
      { href: "/watchlist", label: "Watchlist" },
    ],
  },
  {
    label: "Ads",
    links: [
      { href: "/reports", label: "Ad report" },
      { href: "/media-buying", label: "Media buying" },
      { href: "/accounts", label: "Accounts" },
    ],
  },
  {
    label: "Success",
    links: [
      { href: "/tasks", label: "Tasks" },
      { href: "/tickets", label: "Tickets" },
      { href: "/whatsapp", label: "WhatsApp" },
      { href: "/meetings", label: "Meetings" },
      { href: "/csm", label: "CSM" },
    ],
  },
  {
    label: "System",
    links: [{ href: "/integrations", label: "Integrations" }],
  },
];

export function AppShell({
  viewer,
  path,
  children,
}: {
  viewer: SessionViewer | null;
  path: string;
  children: React.ReactNode;
}) {
  const initial = (viewer?.name || "?").slice(0, 1).toUpperCase();
  const groups =
    viewer?.role === "executive"
      ? [
          ...GROUPS,
          {
            label: "Executive",
            links: [
              { href: "/executive", label: "Company money" },
              { href: "/executive/ads", label: "CGF ads" },
            ],
          },
        ]
      : GROUPS;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="badge">C</span>
          <span>CGF Success OS</span>
        </div>
        <div className="nav-groups">
        {groups.map((group) => (
          <div key={group.label}>
            <div className="nav-label">{group.label}</div>
            <nav className="nav">
              {group.links.map((link) => (
                <Link key={link.href} href={link.href} className={path === link.href || (link.href !== "/" && path.startsWith(link.href)) ? "active" : ""}>
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>
        ))}
        </div>
        <div className="sidebar-user">
          <span className="avatar">{initial}</span>
          <span>
            {viewer?.name || "Signed out"}
            <small>{viewer ? `${viewer.role === "executive" ? "Executive" : "CSM"} · ${viewer.email || "Signed in"}` : "Sign in to open the app"}</small>
          </span>
        </div>
      </aside>
      <div className="main">
        {viewer ? <RefreshStatus /> : null}
        {children}
      </div>
    </div>
  );
}
