'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PanelLeftClose, PanelLeftOpen, Settings, X } from 'lucide-react';
import { useState } from 'react';
import { navigationItems } from './navigation';
import { SidebarAccount } from './sidebar-account';
import type { AppShellViewer } from './types';

type AppSidebarProps = {
  viewer: AppShellViewer;
  mobile?: boolean;
  onClose?: () => void;
  onNavigate?: () => void;
};

export function AppSidebar({
  viewer,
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
          collapsed ? 'justify-center px-2' : 'w-65 justify-between gap-3 px-5'
        }`}
      >
        {collapsed ? (
          <button
            type="button"
            onClick={() => setDesktopCollapsed(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="inline-flex size-10 items-center justify-center rounded-xl transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-gold"
          >
            <Image
              src="/ai-job-search-1.png"
              alt="AI Powered Job Search"
              width={36}
              height={36}
              loading="eager"
              className="size-9 object-contain drop-shadow-[0_8px_14px_rgba(194,65,12,0.35)]"
            />
          </button>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-3">
              <Image
                src="/ai-job-search-1.png"
                alt="AI Powered Job Search"
                width={40}
                height={40}
                loading="eager"
                className="size-10 shrink-0 object-contain drop-shadow-[0_8px_14px_rgba(194,65,12,0.35)]"
              />
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold tracking-tight">
                  AI Powered
                </h2>
                <p className="whitespace-nowrap text-xs text-stone-400">
                  Job Search
                </p>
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
        className={`flex-1 overflow-x-hidden overflow-y-auto px-3 py-6 scrollbar-none [&::-webkit-scrollbar]:hidden ${
          collapsed ? '' : 'w-65'
        }`}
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
                  {collapsed && (
                    <span className="sr-only">{item.title} — Soon</span>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={onNavigate}
                title={collapsed ? item.title : undefined}
                aria-label={collapsed ? item.title : undefined}
                aria-current={active ? 'page' : undefined}
                className={classes}
              >
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                {!collapsed && (
                  <span className="truncate text-sm font-medium">
                    {item.title}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </nav>

      {!collapsed && (
        <div
          className={`w-65 shrink-0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] ${
            mobile ? 'border-t border-white/10 pt-4' : 'pt-2'
          }`}
        >
          <Link
            href="/settings"
            onClick={onNavigate}
            aria-current={isActive('/settings') ? 'page' : undefined}
            className={`flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-gold ${
              isActive('/settings')
                ? 'bg-gold/15 text-gold'
                : 'text-stone-300 hover:bg-white/7 hover:text-white'
            }`}
          >
            <Settings className="size-5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">Settings</span>
          </Link>

          {viewer.kind === 'authenticated' && (
            <SidebarAccount
              userName={viewer.userName}
              userEmail={viewer.userEmail}
              onNavigate={onNavigate}
            />
          )}

          <div
            className={`px-2 text-center text-[11px] leading-5 antialiased ${
              viewer.kind === 'authenticated'
                ? 'mt-4'
                : 'mt-2 border-t border-white/10 pt-4'
            }`}
          >
            <p className="whitespace-nowrap text-stone-400">
              Crafted with 🧡 by Sunny
            </p>
            <p className="mt-1 whitespace-nowrap text-stone-500">
              Reach out to me at{' '}
              <a
                href="https://sraj.netlify.app"
                target="_blank"
                rel="noreferrer"
                className="whitespace-nowrap underline decoration-mustard underline-offset-2 transition-colors hover:text-stone-300 hover:decoration-gold"
              >
                sraj.netlify.app
              </a>
            </p>
          </div>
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
