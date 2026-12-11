'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Flame, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useState } from 'react';
import { navigationItems } from './navigation';

type AppSidebarProps = {
  mobile?: boolean;
  onClose?: () => void;
  onNavigate?: () => void;
};

export function AppSidebar({
  mobile = false,
  onClose,
  onNavigate,
}: AppSidebarProps) {
  const pathname = usePathname();
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const collapsed = mobile ? false : desktopCollapsed;

  function isActive(href: string) {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <aside
      className={`sticky top-0 flex shrink-0 flex-col overflow-hidden bg-sidebar text-white transition-[width] duration-300 ${
        mobile ? 'h-dvh' : 'h-screen'
      } ${collapsed ? 'w-19' : 'w-65'}`}
    >
      <div
        className={`flex h-20 shrink-0 items-center border-b border-white/10 ${
          collapsed ? 'justify-center px-2' : 'justify-between gap-3 px-5'
        }`}
      >
        {collapsed ? (
          <button
            type="button"
            onClick={() => setDesktopCollapsed(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="inline-flex size-10 items-center justify-center rounded-xl text-gold transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-gold"
          >
            <Flame className="size-6" aria-hidden="true" />
          </button>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-3">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-lg shadow-primary/20">
                <Flame className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight">
                  AI Powered Job Search
                </p>
                <p className="text-xs text-stone-400">Career workspace</p>
              </div>
            </div>
            <button
              type="button"
              onClick={
                mobile ? onClose : () => setDesktopCollapsed((value) => !value)
              }
              aria-label={mobile ? 'Close navigation menu' : 'Collapse sidebar'}
              title={mobile ? 'Close navigation menu' : 'Collapse sidebar'}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-gold"
            >
              {mobile ? (
                <X className="size-5" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="size-5" aria-hidden="true" />
              )}
            </button>
          </>
        )}
      </div>

      <nav
        aria-label="Workspace"
        className="flex-1 overflow-x-hidden overflow-y-auto px-3 py-6"
      >
        {!collapsed && (
          <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-[0.16em] text-stone-400">
            Workspace
          </p>
        )}
        <div className="space-y-1.5">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            const active = item.href ? isActive(item.href) : false;
            const classes = `flex h-11 items-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-gold ${
              collapsed ? 'justify-center' : 'gap-3 px-3'
            } ${
              active
                ? 'bg-gold/15 text-gold'
                : item.soon
                  ? 'cursor-not-allowed text-stone-500'
                  : 'text-stone-300 hover:bg-white/7 hover:text-white'
            }`;

            if (!item.href) {
              return (
                <div
                  key={item.title}
                  className={classes}
                  title={`${item.title} — Soon`}
                  aria-disabled="true"
                >
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  {!collapsed && (
                    <>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {item.title}
                      </span>
                      <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                        Soon
                      </span>
                    </>
                  )}
                  {collapsed && <span className="sr-only">{item.title} — Soon</span>}
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                title={collapsed ? item.title : undefined}
                aria-label={collapsed ? item.title : undefined}
                aria-current={active ? 'page' : undefined}
                className={classes}
              >
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                {!collapsed && (
                  <span className="truncate text-sm font-medium">{item.title}</span>
                )}
              </Link>
            );
          })}
        </div>
      </nav>

      {!collapsed && (
        <div className="shrink-0 border-t border-white/10 px-5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <p className="text-xs leading-5 text-stone-400">
            Build a focused search from the career portals you trust.
          </p>
        </div>
      )}

      {collapsed && !mobile && (
        <button
          type="button"
          onClick={() => setDesktopCollapsed(false)}
          aria-label="Expand sidebar"
          title="Expand sidebar"
          className="mb-4 self-center rounded-lg p-2 text-stone-400 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-gold"
        >
          <PanelLeftOpen className="size-5" aria-hidden="true" />
        </button>
      )}
    </aside>
  );
}
