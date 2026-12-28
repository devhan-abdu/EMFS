'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  BookOpen,
  BookOpenCheck,
  LineChart,
  NotebookPen,
  Users,
} from 'lucide-react';

import { Lotus } from '@/components/shared/lotus';
import { ModeToggle } from '@/components/ui/mode-toggle';
import { cn } from '@/lib/utils';

const memberNav = [
  { title: 'Today', url: '/me', matchPrefix: '/me/today', icon: BookOpenCheck },
  {
    title: 'Books',
    url: '/me/books',
    matchPrefix: '/me/books',
    icon: BookOpen,
  },
  {
    title: 'Progress',
    url: '/me/progress',
    matchPrefix: '/me/progress',
    icon: LineChart,
  },
  {
    title: 'Reflections',
    url: '/me/reflections',
    matchPrefix: '/me/reflections',
    icon: NotebookPen,
  },
  { title: 'Group', url: '/me/group', matchPrefix: '/me/group', icon: Users },
] as const;

export function MemberNav({ userInitials = 'M' }: { userInitials?: string }) {
  const pathname = usePathname();
  const { setTheme } = useTheme();

  React.useEffect(() => {
    try {
      const stored = window.localStorage.getItem('theme');
      const tgScheme = window.Telegram?.WebApp?.colorScheme;
      if (!stored && (tgScheme === 'dark' || tgScheme === 'light')) {
        setTheme(tgScheme);
      }
    } catch {
      // Ignore storage access errors in restricted webviews.
    }
  }, [setTheme]);

  const isActive = (item: (typeof memberNav)[number]) =>
    item.url === '/me'
      ? pathname === '/me' || pathname.startsWith('/me/today')
      : pathname.startsWith(item.matchPrefix);

  const activeItem = memberNav.find((item) => isActive(item)) ?? memberNav[0];

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-lg items-center gap-2 px-4">
          <Link href="/me" className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-xl bg-accent text-primary">
              <Lotus className="size-6" />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-foreground">
                {activeItem.title}
              </p>
              <p className="text-xs text-muted-foreground">EMFSC</p>
            </div>
          </Link>

          <div className="ml-auto flex items-center gap-2">
            <ModeToggle />
            <Link
              href="/me/group"
              className="flex size-8 items-center justify-center rounded-full bg-surface-container text-xs font-semibold text-foreground"
              aria-label="Your pace group"
            >
              {userInitials}
            </Link>
          </div>
        </div>
      </header>

      <nav
        aria-label="Member navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 backdrop-blur"
      >
        <div className="mx-auto grid w-full max-w-lg grid-cols-5 px-2 py-2">
          {memberNav.map((item) => {
            const active = isActive(item);
            return (
              <Link
                key={item.url}
                href={item.url}
                className={cn(
                  'flex flex-col items-center justify-center gap-2 rounded-xl py-2 text-xs font-medium transition-colors',
                  active
                    ? 'text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-12 items-center justify-center rounded-full transition-colors',
                    active ? 'bg-accent text-primary' : 'bg-transparent',
                  )}
                >
                  <item.icon className="size-4" />
                </span>
                <span className="truncate">{item.title}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
