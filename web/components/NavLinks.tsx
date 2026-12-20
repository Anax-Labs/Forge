"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [["/", "Overview"], ["/repos", "Repositories"], ["/how-it-works", "How it works"]];

export function NavLinks() {
  const path = usePathname();
  return (
    <div className="pill-nav">
      {LINKS.map(([href, label]) => {
        const on = path === href || (href === "/repos" && path.startsWith("/repo/"));
        return <Link key={href} href={href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>{label}</Link>;
      })}
    </div>
  );
}
