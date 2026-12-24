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
  RotateCcw,
  ScrollText,
  Search,
  Settings,
  Stethoscope,
  UserPlus,
  Users,
  Wallet,
  X,
  House,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { InputGroup } from "@/components/ui/input";
import { ar } from "@/lib/i18n/ar";
import { cn } from "@/lib/utils";

import { Avatar } from "./avatar";
import { DemoUiHelpers } from "./demo-ui-helpers";
import { NavLinkIndicator } from "./nav-link-indicator";
import { dispatchNavStart } from "./navigation-progress";
import { SignOutButton } from "./sign-out-button";
import { SessionWarmMarker } from "./slow-wait-notice";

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
              <NavLinkIndicator />
            </Link>
          );
        })}
      </nav>
      <div className="m-3 rounded-xl bg-subtle border border-line p-3 flex items-center gap-3">
        <Avatar name={userLabel} color="#B45309" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-ink truncate text-start">
            <span dir="ltr">{userLabel}</span>
          </p>
          <p className="text-xs text-muted">{ar.shell.receptionRole}</p>
        </div>
        <SignOutButton />
      </div>
    </aside>
  );
}

function Topbar({
  pathname,
  userLabel,
  isDemo,
  onRequestDemoReset,
}: {
  pathname: string;
  userLabel: string;
  isDemo: boolean;
  onRequestDemoReset: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [shortcutLabel, setShortcutLabel] = useState("Ctrl K");
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  void pathname;

  useEffect(() => {
    const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    const t = setTimeout(() => {
      if (isMac) setShortcutLabel("⌘ K");
      setIsTouchDevice(coarse);
    }, 0);

    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const showShortcutBadge = !searchFocused && searchValue.length === 0 && !isTouchDevice;

  return (
    <header className="no-print sticky top-0 z-30 flex items-center gap-3 h-16 px-4 lg:px-8 border-b border-line bg-card/95 backdrop-blur">
      <form
        action="/clients"
        method="get"
        onSubmit={() => dispatchNavStart()}
        className="flex-1 min-w-0 md:min-w-[280px] lg:min-w-[360px] max-w-xl me-auto"
        role="search"
      >
        <InputGroup
          ref={searchInputRef}
          type="text"
          inputMode="search"
          name="q"
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              if (searchValue.length > 0) {
                setSearchValue("");
              } else {
                searchInputRef.current?.blur();
              }
            }
          }}
          aria-label={ar.shell.searchLabel}
          placeholder={ar.shell.searchPlaceholder}
          containerClassName="bg-subtle"
          startAddon={<Search className="w-4 h-4" aria-hidden="true" />}
          endAddon={
            searchValue.length > 0 ? (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setSearchValue("");
                  searchInputRef.current?.focus();
                }}
                aria-label={ar.shell.clearSearch}
                data-testid="global-search-clear"
                className="inline-flex w-7 h-7 items-center justify-center rounded-md text-muted hover:bg-card hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : showShortcutBadge ? (
              <kbd
                data-testid="global-search-kbd"
                dir="ltr"
                className="hidden md:inline-flex h-6 items-center rounded border border-line bg-card px-1.5 text-xs text-muted pointer-events-none select-none whitespace-nowrap"
              >
                {shortcutLabel}
              </kbd>
            ) : undefined
          }
        />
      </form>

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
              <p className="text-sm font-medium text-ink truncate text-start">
                <span dir="ltr">{userLabel}</span>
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
            {isDemo ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onRequestDemoReset();
                }}
                className="w-full flex items-center gap-3 rounded-lg px-3 h-10 text-sm text-amber-900 hover:bg-amber-50"
              >
                <RotateCcw className="w-4 h-4 text-amber-700" aria-hidden="true" />
                {ar.demo.resetButton}
              </button>
            ) : null}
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
  isDemo = false,
  showDemoBanner = false,
  children,
}: {
  userLabel: string;
  isDemo?: boolean;
  showDemoBanner?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "/";
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  return (
    <div className="flex min-h-screen bg-canvas">
      <SessionWarmMarker />
      <Sidebar pathname={pathname} userLabel={userLabel} />
      <div className="flex-1 min-w-0 flex flex-col">
        {isDemo ? (
          <DemoUiHelpers
            showBanner={showDemoBanner}
            confirmOpen={resetConfirmOpen}
            onConfirmOpenChange={setResetConfirmOpen}
          />
        ) : null}
        <Topbar
          pathname={pathname}
          userLabel={userLabel}
          isDemo={isDemo}
          onRequestDemoReset={() => setResetConfirmOpen(true)}
        />
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 pb-24 md:pb-8">{children}</main>
      </div>
      <MobileNav pathname={pathname} />
    </div>
  );
}
