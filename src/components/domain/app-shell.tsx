"use client";

import {
  Banknote,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  Compass,
  ListChecks,
  Menu,
  PhoneCall,
  Plus,
  ScrollText,
  Search,
  Settings,
  Stethoscope,
  UserPlus,
  Users,
  Wallet,
  House,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";

import { Avatar } from "./avatar";
import { SignOutButton } from "./sign-out-button";

type NavItem = { href: string; label: string; icon: LucideIcon; match: string };

const NAV: NavItem[] = [
  { href: "/", label: ar.nav.dashboard, icon: House, match: "/" },
  { href: "/calendar", label: ar.nav.calendar, icon: CalendarDays, match: "/calendar" },
  { href: "/clients", label: ar.nav.clients, icon: Users, match: "/clients" },
  { href: "/followups", label: ar.nav.followups, icon: PhoneCall, match: "/followups" },
  { href: "/specialists", label: ar.nav.specialists, icon: Stethoscope, match: "/specialists" },
  { href: "/services", label: ar.nav.services, icon: ListChecks, match: "/services" },
  { href: "/finance", label: ar.nav.finance, icon: Wallet, match: "/finance" },
  { href: "/settings", label: ar.nav.settings, icon: Settings, match: "/settings" },
];

function isActive(pathname: string, item: NavItem): boolean {
  if (item.href === "/") return pathname === "/";
  return pathname === item.match || pathname.startsWith(`${item.match}/`);
}

function Brand() {
  return (
    <div className="flex items-center gap-3 px-5 h-16 border-b border-line">
      <span className="inline-flex w-9 h-9 items-center justify-center rounded-xl bg-primary-gradient text-white">
        <Compass className="w-5 h-5" aria-hidden="true" />
      </span>
      <div>
        <p className="text-lg font-bold text-ink leading-tight">بوصلة</p>
        <p className="text-xs text-muted">{ar.appTagline}</p>
      </div>
    </div>
  );
}

function Sidebar({ pathname, userLabel }: { pathname: string; userLabel: string }) {
  return (
    <aside className="no-print hidden md:flex w-64 shrink-0 flex-col border-e border-line bg-card sticky top-0 h-screen">
      <Brand />
      <nav className="flex-1 flex flex-col gap-1 p-3 overflow-y-auto" aria-label={ar.shell.mainNavLabel}>
        {NAV.map((item) => {
          const active = isActive(pathname, item);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 h-11 px-3 rounded-lg text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                active ? "bg-primary-50 text-primary-700" : "text-ink/80 hover:bg-subtle hover:text-ink",
              )}
            >
              <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="flex-1">{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="m-3 rounded-xl bg-subtle border border-line p-3 flex items-center gap-3">
        <Avatar name={userLabel} color="#B45309" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-ink truncate" dir="ltr" style={{ textAlign: "right" }}>
            {userLabel}
          </p>
          <p className="text-xs text-muted">{ar.shell.receptionRole}</p>
        </div>
        <SignOutButton />
      </div>
    </aside>
  );
}

function Topbar({ pathname, userLabel }: { pathname: string; userLabel: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  void pathname;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>('input[name="q"]')?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
  return (
    <header className="no-print sticky top-0 z-30 flex items-center gap-3 h-16 px-4 lg:px-8 border-b border-line bg-card/95 backdrop-blur">
      <form action="/clients" method="get" className="relative flex-1 min-w-0 max-w-xl" role="search">
        <span className="absolute start-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none">
          <Search className="w-4 h-4" aria-hidden="true" />
        </span>
        <input
          type="search"
          name="q"
          aria-label={ar.shell.searchLabel}
          placeholder={ar.shell.searchPlaceholder}
          className="h-11 w-full rounded-lg border border-line bg-subtle px-3 ps-10 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
        />
        <kbd
          className="hidden lg:inline-flex absolute end-3 top-1/2 -translate-y-1/2 h-6 items-center rounded border border-line bg-card px-1.5 text-xs text-muted"
          dir="ltr"
        >
          Ctrl K
        </kbd>
      </form>
      <div className="flex-1" />

      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setNewOpen((v) => !v);
            setMenuOpen(false);
          }}
          aria-haspopup="menu"
          aria-expanded={newOpen}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-primary-gradient text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          {ar.shell.newMenu}
          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        {newOpen ? (
          <div
            role="menu"
            className="absolute end-0 top-12 w-52 rounded-xl border border-line bg-card shadow-lg p-1.5 z-40"
          >
            <Link
              href="/clients/new"
              role="menuitem"
              onClick={() => setNewOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 h-10 text-sm hover:bg-subtle"
            >
              <UserPlus className="w-4 h-4 text-primary" aria-hidden="true" />
              {ar.shell.newClient}
            </Link>
            <Link
              href="/calendar?new=1"
              role="menuitem"
              onClick={() => setNewOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 h-10 text-sm hover:bg-subtle"
            >
              <CalendarPlus className="w-4 h-4 text-primary" aria-hidden="true" />
              {ar.shell.newAppointment}
            </Link>
            <Link
              href="/finance?newPayment=1"
              role="menuitem"
              onClick={() => setNewOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 h-10 text-sm hover:bg-subtle"
            >
              <Banknote className="w-4 h-4 text-primary" aria-hidden="true" />
              {ar.shell.newPayment}
            </Link>
          </div>
        ) : null}
      </div>

      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setMenuOpen((v) => !v);
            setNewOpen(false);
          }}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={ar.shell.userMenu}
          className="inline-flex items-center gap-2 rounded-lg px-2 h-10 hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <Avatar name={userLabel} color="#B45309" className="w-8 h-8" />
          <ChevronDown className="w-4 h-4 text-muted" aria-hidden="true" />
        </button>
        {menuOpen ? (
          <div
            role="menu"
            className="absolute end-0 top-12 w-56 rounded-xl border border-line bg-card shadow-lg p-1.5 z-40"
          >
            <div className="px-3 py-2 border-b border-line mb-1">
              <p className="text-sm font-medium text-ink truncate" dir="ltr" style={{ textAlign: "right" }}>
                {userLabel}
              </p>
              <p className="text-xs text-muted">{ar.shell.receptionRole}</p>
            </div>
            <Link
              href="/settings"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 h-10 text-sm hover:bg-subtle"
            >
              <Settings className="w-4 h-4 text-primary" aria-hidden="true" />
              {ar.nav.settings}
            </Link>
            <Link
              href="/audit"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 h-10 text-sm hover:bg-subtle"
            >
              <ScrollText className="w-4 h-4 text-primary" aria-hidden="true" />
              {ar.nav.audit}
            </Link>
          </div>
        ) : null}
      </div>
    </header>
  );
}

function MobileNav({ pathname }: { pathname: string }) {
  const items: NavItem[] = [NAV[0], NAV[1], NAV[2], NAV[3], NAV[7]];
  return (
    <nav
      className="no-print fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      aria-label={ar.shell.mobileNavLabel}
    >
      {items.map((item) => {
        const active = isActive(pathname, item);
        const Icon = item.label === ar.nav.settings ? Menu : item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-col items-center gap-1 py-2 text-[11px]",
              active ? "text-primary-700 font-semibold" : "text-muted",
            )}
          >
            <Icon className="w-5 h-5" aria-hidden="true" />
            {item.label.replace(" (المواعيد)", "").replace("الأسبوعية", "")}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({
  userLabel,
  children,
}: {
  userLabel: string;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "/";
  return (
    <div className="flex min-h-screen bg-canvas">
      <Sidebar pathname={pathname} userLabel={userLabel} />
      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar pathname={pathname} userLabel={userLabel} />
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 pb-24 md:pb-8">{children}</main>
      </div>
      <MobileNav pathname={pathname} />
    </div>
  );
}
