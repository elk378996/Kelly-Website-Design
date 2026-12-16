"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/", label: "Today", icon: "home" },
  { href: "/log", label: "Log", icon: "log" },
  { href: "/care", label: "Care", icon: "care" },
  { href: "/nutrition", label: "Food", icon: "food" },
  { href: "/more", label: "More", icon: "more" },
];

export function TabBar() {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="Primary">
      {tabs.map((tab) => {
        const more = ["/more", "/lungs", "/history", "/visit", "/alerts", "/settings"].some((item) => path.startsWith(item));
        const on = tab.href === "/" ? path === "/" : tab.href === "/more" ? more : path.startsWith(tab.href);
        return (
          <Link key={tab.href} href={tab.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>
            <Icon name={tab.icon} />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

function Icon({ name }: { name: string }) {
  const common = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, "aria-hidden": true as const };
  if (name === "home") return <svg {...common}><path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" /></svg>;
  if (name === "log") return <svg {...common}><path d="M8 4h8a2 2 0 0 1 2 2v14l-6-3-6 3V6a2 2 0 0 1 2-2z" /></svg>;
  if (name === "care") return <svg {...common}><circle cx="12" cy="12" r="8" /><path d="m8.5 12.2 2.3 2.3 4.7-5" /></svg>;
  if (name === "food") return <svg {...common}><path d="M12 21a7 7 0 0 0 7-7c0-4-3-8-7-11-4 3-7 7-7 11a7 7 0 0 0 7 7z" /></svg>;
  return <svg {...common}><circle cx="6" cy="12" r="1.3" fill="currentColor" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /><circle cx="18" cy="12" r="1.3" fill="currentColor" /></svg>;
}
