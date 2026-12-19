import { Link, Outlet } from '@tanstack/react-router';
import {
  BookOpen,
  Home,
  Library,
  PenLine,
  ChartNoAxesColumnIncreasing,
  Users,
  ChevronDown,
  ArrowUpRight,
  CircleUserRound,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MemberProvider } from '@/lib/member/store';

const tabs = [
  { to: '/member-workspace', label: 'Home', icon: Home },
  { to: '/member-workspace/books', label: 'Library', icon: Library },
  { to: '/member-workspace/reflections', label: 'Reflections', icon: PenLine },
  {
    to: '/member-workspace/progress',
    label: 'Progress',
    icon: ChartNoAxesColumnIncreasing,
  },
  { to: '/member-workspace/group', label: 'Group', icon: Users },
] as const;
export function MemberShell() {
  return (
    <MemberProvider>
      <div className="min-h-dvh bg-background">
        <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r border-border bg-surface md:flex">
          <Link
            to="/member-workspace"
            className="flex items-center gap-3 px-6 py-8"
          >
            <BookOpen className="size-7 text-teal-foreground" />
            <span className="font-display text-xl font-semibold">
              EMFSC
              <span className="block font-sans text-xs font-normal text-muted-foreground">
                My reading space
              </span>
            </span>
          </Link>
          <div className="mx-4 flex items-center justify-between border-y border-border py-4 text-xs">
            <span>Batch 4 · 10-page group</span>
            <ChevronDown className="size-3 text-muted-foreground" />
          </div>
          <p className="px-6 pb-3 pt-7 text-[10px] font-semibold uppercase text-muted-foreground">
            Personal workspace
          </p>
          <nav aria-label="Member sidebar" className="space-y-1 px-3">
            {tabs.map((tab) => (
              <Link
                key={tab.to}
                to={tab.to}
                activeOptions={{ exact: tab.to === '/member-workspace' }}
                className="flex items-center gap-3 rounded-md px-3 py-3 text-sm text-muted-foreground hover:bg-muted"
                activeProps={{
                  className: 'bg-accent font-semibold text-accent-foreground',
                }}
              >
                <tab.icon className="size-4" />
                {tab.label === 'Home'
                  ? 'Overview'
                  : tab.label === 'Library'
                    ? 'My library'
                    : tab.label}
              </Link>
            ))}
            <Link
              to="/member-workspace/today"
              className="flex items-center gap-3 rounded-md px-3 py-3 text-sm text-muted-foreground hover:bg-muted"
              activeProps={{
                className: 'bg-accent font-semibold text-accent-foreground',
              }}
            >
              <BookOpen className="size-4" />
              Today's reading
            </Link>
          </nav>
          <div className="mt-auto px-5 pb-6">
            <Button
              asChild
              variant="ghost"
              className="mb-4 w-full justify-between text-muted-foreground"
            >
              <Link to="/pace-workspace">
                Pace admin workspace
                <ArrowUpRight />
              </Link>
            </Button>
            <div className="flex items-center gap-3 border-t border-border pt-5">
              <span className="flex size-9 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                MA
              </span>
              <div>
                <p className="text-sm font-semibold">Muhammed Ahmed</p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  Member · Sample account
                </p>
              </div>
            </div>
          </div>
        </aside>
        <div className="md:ml-60">
          <header className="flex h-16 items-center justify-between border-b border-border bg-surface px-5 md:px-9">
            <Link
              to="/member-workspace"
              className="flex items-center gap-2 text-sm font-semibold"
            >
              <BookOpen className="size-4 text-teal-foreground" />
              <span className="md:hidden">EMFSC</span>
              <span className="hidden md:inline">My reading journey</span>
            </Link>
            <div className="flex items-center gap-3">
              <span className="text-[10px] text-muted-foreground">
                Sample data · Telegram preview only
              </span>
              <CircleUserRound className="size-5 text-muted-foreground" />
            </div>
          </header>
          <main className="mx-auto max-w-6xl px-5 pb-28 pt-7 md:px-9 md:pb-12 md:pt-10">
            <Outlet />
          </main>
        </div>
        <nav
          aria-label="Member bottom tabs"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {tabs.map((tab) => (
            <Link
              key={tab.to}
              to={tab.to}
              activeOptions={{ exact: tab.to === '/member-workspace' }}
              className="flex h-[68px] flex-col items-center justify-center gap-1.5 text-[10px] text-muted-foreground"
              activeProps={{
                className: 'text-teal-foreground font-semibold bg-accent',
              }}
            >
              <tab.icon className="size-5" />
              {tab.label}
            </Link>
          ))}
        </nav>
      </div>
    </MemberProvider>
  );
}
