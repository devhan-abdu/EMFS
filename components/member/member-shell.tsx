'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  BookOpenCheck,
  LineChart,
  NotebookPen,
  Users,
} from 'lucide-react';

import { Lotus } from '@/components/shared/lotus';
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
  const isActive = (item: (typeof memberNav)[number]) =>
    item.url === '/me'
      ? pathname === '/me' || pathname.startsWith('/me/today')
      : pathname.startsWith(item.matchPrefix);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-4xl items-center gap-4 px-4 md:px-8">
          <Link href="/me" className="flex items-center gap-2">
            <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-primary">
              <Lotus className="size-8" />
            </span>
            <span className="hidden font-display text-lg font-semibold text-foreground sm:block">
              EMFSC Book Shelf
            </span>
          </Link>

          <nav
            aria-label="Member navigation"
            className="ml-auto hidden items-center gap-2 md:flex"
          >
            {memberNav.map((item) => (
              <Link
                key={item.url}
                href={item.url}
                className={cn(
                  'rounded-full px-4 py-2 text-sm font-medium transition-colors',
                  isActive(item)
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                )}
              >
                {item.title}
              </Link>
            ))}
          </nav>

          <Link
            href="/me/group"
            className="ml-auto flex size-10 items-center justify-center rounded-full bg-surface-container text-xs font-semibold text-foreground md:ml-2"
            aria-label="Your pace group"
          >
            {userInitials}
          </Link>
        </div>
      </header>

      <nav
        aria-label="Member navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-5">
          {memberNav.map((item) => (
            <Link
              key={item.url}
              href={item.url}
              className={cn(
                'flex flex-col items-center justify-center gap-2 py-2 text-xs font-medium transition-colors',
                isActive(item) ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <item.icon className="size-4" />
              <span className="truncate">{item.title}</span>
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
