import { NotificationBell } from '@/components/notifications/NotificationBell';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { ArrowDownLeft, ArrowLeft, ChevronRight, ChevronsUpDown, Fingerprint, LogOut, PanelLeftClose, PanelLeftOpen, Send, User } from 'lucide-react';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Link, type NavigateFunction } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { PublicSettings } from '@/hooks/useSettings';
import { BrandSnowflake, Garland, SeasonalToggle } from '@/components/seasonal/Decorations';
import { AdSlot } from '@/components/ads/AdSlot';

// Layout shell reproducing the Skyport Panel v1 "inset" sidebar layout.
// MainLayout owns all data; this component only renders it.

interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
}

interface ShellData {
  settings: PublicSettings | undefined;
  navSections: { id: string; label: string; items: NavItem[] }[];
  isActivePath: (path: string) => boolean;
  handleNavPrefetch: (path: string) => void;
  showServerSection: boolean;
  serverName: string;
  balances: { coins: number };
  userData: { global_name: string; email: string };
  getInitials: (name: string | undefined) => string;
  handleLogout: () => void;
  navigate: NavigateFunction;
}

interface Crumb {
  label: string;
  to?: string;
}

interface SidebarGroupProps {
  label: string;
  items: NavItem[];
  isActivePath: (path: string) => boolean;
  onNavigate?: () => void;
  onPrefetch?: (path: string) => void;
}

const SIDEBAR_STORAGE_KEY = 'skyport_sidebar_open';
const EASE = 'ease-[cubic-bezier(0.22,1,0.36,1)]';

function readSidebarPreference() {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function SidebarGroup({ label, items, isActivePath, onNavigate, onPrefetch }: SidebarGroupProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const [indicator, setIndicator] = useState({ top: 0, height: 0, opacity: 0 });
  const activeIndex = items.findIndex((item) => isActivePath(item.path));

  useLayoutEffect(() => {
    const list = listRef.current;
    const target = activeIndex >= 0 ? list?.children[activeIndex] : null;
    if (!(target instanceof HTMLElement)) {
      setIndicator((prev) => ({ ...prev, opacity: 0 }));
      return;
    }
    setIndicator({ top: target.offsetTop, height: target.offsetHeight, opacity: 1 });
  }, [activeIndex, items.length]);

  return (
    <div className="relative flex w-full min-w-0 flex-col px-2">
      <div className="flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium text-sp-sidebar-fg/70">
        {label}
      </div>
      <div className="relative">
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 z-0 rounded-md bg-sp-sidebar-accent transition-[transform,height,opacity] duration-300 ${EASE}`}
          style={{ transform: `translateY(${indicator.top}px)`, height: indicator.height, opacity: indicator.opacity }}
        />
        <ul ref={listRef} className="flex w-full min-w-0 flex-col gap-1">
          {items.map((item) => {
            const active = isActivePath(item.path);
            const Icon = item.icon;
            return (
              <li key={item.path} className="relative">
                <Link
                  to={item.path}
                  onClick={onNavigate}
                  onMouseEnter={() => onPrefetch?.(item.path)}
                  data-active={active}
                  className={`relative z-10 flex h-8 w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-sp-ring ${active
                    ? 'font-medium text-sp-sidebar-fg'
                    : 'text-sp-sidebar-fg/70 hover:text-sp-sidebar-fg'}`}
                >
                  {Icon && <Icon className="size-4 shrink-0" />}
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function SidebarBody({ data, onNavigate }: { data: ShellData; onNavigate?: () => void }) {
  const {
    settings, navSections, isActivePath, handleNavPrefetch, showServerSection, serverName,
    balances, userData, getInitials, handleLogout, navigate,
  } = data;
  const coinTransfer = settings?.features?.coinTransfer !== false;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-sp-sidebar text-sp-sidebar-fg md:rounded-2xl">
      <Garland />
      {/* Brand */}
      <div className="flex flex-col gap-2 p-2">
        <Link
          to="/dashboard"
          onClick={onNavigate}
          className="flex h-12 w-full items-center rounded-md p-2 transition-colors hover:bg-sp-sidebar-accent"
        >
          <span className="truncate text-lg font-semibold tracking-tight">{settings?.name || 'Heliactyl'}</span>
          <span className="ml-2"><BrandSnowflake /></span>
        </Link>
        {showServerSection && (
          <Link
            to="/servers"
            onClick={onNavigate}
            className="flex h-8 w-full items-center gap-2 rounded-md p-2 text-sm text-sp-sidebar-fg/70 transition-colors hover:bg-sp-sidebar-accent hover:text-sp-sidebar-fg"
          >
            <ArrowLeft className="size-4 shrink-0" />
            <span className="truncate">All servers</span>
          </Link>
        )}
      </div>

      {/* Navigation */}
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-clip">
        {navSections.map((section) => (
          <SidebarGroup
            key={section.id}
            label={section.id === 'server' && serverName ? serverName : section.label}
            items={section.items}
            isActivePath={isActivePath}
            onNavigate={onNavigate}
            onPrefetch={handleNavPrefetch}
          />
        ))}
        {!onNavigate && <AdSlot slot="sidebar_desktop" className="mt-2" />}
      </div>

      {/* Footer */}
      <div className="flex flex-col gap-2 p-2">
        <div className="rounded-md border border-sp-sidebar-accent px-2.5 py-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-sp-sidebar-fg/70">Coins</span>
            <span className="font-mono font-medium tabular-nums">{balances.coins.toFixed(2)}</span>
          </div>
          {coinTransfer && (
            <div className="mt-2 grid grid-cols-2 gap-1">
              <Link
                to="/wallet?action=send"
                onClick={onNavigate}
                className="flex h-7 items-center justify-center gap-1.5 rounded-md text-xs font-medium text-sp-sidebar-fg/80 transition-colors hover:bg-sp-sidebar-accent hover:text-sp-sidebar-fg"
              >
                <Send className="size-3" />
                Send
              </Link>
              <Link
                to="/wallet?action=receive"
                onClick={onNavigate}
                className="flex h-7 items-center justify-center gap-1.5 rounded-md text-xs font-medium text-sp-sidebar-fg/80 transition-colors hover:bg-sp-sidebar-accent hover:text-sp-sidebar-fg"
              >
                <ArrowDownLeft className="size-3" />
                Receive
              </Link>
            </div>
          )}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="group flex min-h-12 w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm outline-none transition-colors hover:bg-sp-sidebar-accent focus-visible:ring-2 focus-visible:ring-sp-ring data-[state=open]:bg-sp-sidebar-accent"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sp-muted text-xs text-sp-muted-fg">
                {getInitials(userData.global_name)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="truncate text-sm font-medium">{userData.global_name}</span>
              </span>
              <ChevronsUpDown className="ml-auto size-4 shrink-0" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="start"
            sideOffset={6}
            className="w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-lg border border-sp-border bg-sp-popover p-1 text-sp-fg shadow-md"
          >
            <div className="flex items-center gap-2 px-1.5 py-1.5 text-left text-sm">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sp-muted text-xs text-sp-muted-fg">
                {getInitials(userData.global_name)}
              </span>
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate font-medium">{userData.global_name}</span>
                <span className="truncate text-xs text-sp-muted-fg">{userData.email}</span>
              </span>
            </div>
            <DropdownMenuSeparator className="-mx-1 my-1 h-px bg-sp-border" />
            <DropdownMenuItem
              className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-sp-accent"
              onSelect={() => { onNavigate?.(); navigate('/account'); }}
            >
              <User className="size-4 text-sp-muted-fg" />
              Account
            </DropdownMenuItem>
            <DropdownMenuItem
              className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-sp-accent"
              onSelect={() => { onNavigate?.(); navigate('/passkeys'); }}
            >
              <Fingerprint className="size-4 text-sp-muted-fg" />
              Passkeys
            </DropdownMenuItem>
            <DropdownMenuSeparator className="-mx-1 my-1 h-px bg-sp-border" />
            <DropdownMenuItem
              className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-sp-accent"
              onSelect={() => { onNavigate?.(); handleLogout(); }}
            >
              <LogOut className="size-4 text-sp-muted-fg" />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm text-sp-muted-fg sm:gap-2.5">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li key={`${crumb.label}-${index}`} className="inline-flex min-w-0 items-center gap-1.5 sm:gap-2.5">
              {index > 0 && <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />}
              {last || !crumb.to ? (
                <span aria-current={last ? 'page' : undefined} className={`truncate ${last ? 'text-sp-fg' : ''}`}>{crumb.label}</span>
              ) : (
                <Link to={crumb.to} className="truncate transition-colors hover:text-sp-fg">{crumb.label}</Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function SkyportShell({ data, crumbs, children }: { data: ShellData; crumbs: Crumb[]; children: ReactNode }) {
  const [desktopOpen, setDesktopOpen] = useState(readSidebarPreference);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleSidebar = useCallback(() => {
    if (window.matchMedia('(min-width: 768px)').matches) {
      setDesktopOpen((open) => {
        const next = !open;
        try { localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next)); } catch { /* storage unavailable */ }
        return next;
      });
    } else {
      setMobileOpen(true);
    }
  }, []);

  const closeMobile = useCallback(() => setMobileOpen(false), []);

  return (
    <div data-skyport-shell className="flex min-h-svh w-full bg-sp-sidebar font-sans text-sp-fg antialiased">
      {/* Desktop sidebar: a spacer reserves width, the fixed panel slides. */}
      <div className="hidden md:block" data-state={desktopOpen ? 'expanded' : 'collapsed'}>
        <div className={`h-svh transition-[width] duration-300 ${EASE} ${desktopOpen ? 'w-64' : 'w-0'}`} />
        <aside
          inert={!desktopOpen}
          aria-hidden={!desktopOpen}
          className={`fixed inset-y-0 z-10 flex h-svh w-64 p-2 transition-[left] duration-300 ${EASE} ${desktopOpen ? 'left-0' : '-left-64'}`}
        >
          <SidebarBody data={data} />
        </aside>
      </div>

      {/* Mobile sidebar */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 border-none bg-sp-sidebar p-0 [&>button]:hidden">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarBody data={data} onNavigate={closeMobile} />
        </SheetContent>
      </Sheet>

      {/* Inset content */}
      <main
        className={`relative flex min-h-svh min-w-0 max-w-full flex-1 flex-col overflow-x-hidden bg-sp-bg md:m-2 md:min-h-[calc(100svh-1rem)] md:rounded-xl md:shadow-sm ${desktopOpen ? 'md:ml-0' : ''}`}
      >
        <header className="flex h-16 shrink-0 items-center gap-2 border-b border-sp-sidebar-border/50 px-4">
          <button
            type="button"
            onClick={toggleSidebar}
            className="sp-hatch -ml-1 inline-flex h-7 w-7 items-center justify-center rounded-md transition-all duration-150 ease-out hover:bg-sp-accent active:scale-95"
            aria-label="Toggle sidebar"
          >
            {desktopOpen ? <PanelLeftClose className="size-4 max-md:hidden" /> : <PanelLeftOpen className="size-4 max-md:hidden" />}
            <PanelLeftOpen className="size-4 md:hidden" />
          </button>
          <Breadcrumbs crumbs={crumbs} />
          <div className="ml-auto flex items-center gap-1">
            <SeasonalToggle />
            <NotificationBell side="bottom" align="end" />
          </div>
        </header>
        <div data-shell="content" className="min-w-0 flex-1 px-4 py-6">
          {children}
        </div>
      </main>
    </div>
  );
}
