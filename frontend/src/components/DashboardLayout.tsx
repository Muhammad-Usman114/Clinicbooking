import Link from "next/link";

export type DashNavItem = { href: string; label: string };

/** Shared slate-sidebar shell for the three dashboards (approved design:
 * same shell everywhere, so a user learns it once). On mobile the sidebar
 * becomes a horizontal row of links. */
export default function DashboardLayout({
  title,
  nav,
  active,
  children,
}: {
  title: string;
  nav: DashNavItem[];
  active: string;
  children: React.ReactNode;
}) {
  return (
    <div className="container page">
      <div className="dash">
        <aside className="dash-sidebar" aria-label="Dashboard menu">
          <h3>{title}</h3>
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className={item.href === active ? "on" : ""}>
              {item.label}
            </Link>
          ))}
        </aside>
        <div className="dash-content">{children}</div>
      </div>
    </div>
  );
}
