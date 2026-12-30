'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  CalendarCheck,
  ChevronRight,
  Flame,
  Search,
  Users,
} from 'lucide-react';

import { MemberOutreachActions } from '@/components/admin/pace-groups/member-outreach-actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { PaceGroupMembersData } from '@/lib/services/curriculum/member-activity';

type StatusFilter = 'all' | 'follow-up' | 'active-streak';

export function MembersWorkspace({ data }: { data: PaceGroupMembersData }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');

  const counts = useMemo(() => {
    let followUp = 0;
    let activeStreak = 0;
    for (const member of data.members) {
      if (member.needsFollowUp) followUp += 1;
      if (member.readingStreak > 0) activeStreak += 1;
    }
    return {
      all: data.members.length,
      followUp,
      activeStreak,
    };
  }, [data.members]);

  const filteredMembers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return data.members.filter((member) => {
      if (query && !member.name.toLowerCase().includes(query)) {
        return false;
      }
      if (filter === 'follow-up') return member.needsFollowUp;
      if (filter === 'active-streak') return member.readingStreak > 0;
      return true;
    });
  }, [data.members, filter, search]);

  if (data.members.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center">
          <Users aria-hidden="true" className="size-8 text-muted-foreground" />
          <h2 className="text-base font-semibold">No members to show</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            {data.scope === 'assigned'
              ? 'No active members are currently assigned to you in this pace group.'
              : 'No active members are currently enrolled in this pace group.'}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search members by name..."
            aria-label="Search members by name"
            className="pl-10"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={filter === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('all')}
          >
            All ({counts.all})
          </Button>
          <Button
            type="button"
            variant={filter === 'follow-up' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('follow-up')}
          >
            Needs follow-up ({counts.followUp})
          </Button>
          <Button
            type="button"
            variant={filter === 'active-streak' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('active-streak')}
          >
            Active streak ({counts.activeStreak})
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Showing {filteredMembers.length} of {data.members.length} members
          {data.scope === 'assigned'
            ? ` · assigned to you (${data.groupSize} in group)`
            : ''}
        </span>
        <span>
          {data.book.title} · {data.totalPublishedTasks} published reading{' '}
          {data.totalPublishedTasks === 1 ? 'task' : 'tasks'}
        </span>
      </div>

      {filteredMembers.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-4 py-10 text-center">
            <p className="text-sm text-muted-foreground">
              No members match your current search or filter.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch('');
                setFilter('all');
              }}
            >
              Reset filters
            </Button>
          </CardContent>
        </Card>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {filteredMembers.map((member) => {
            const detailHref = `/admin/g/${data.group.id}/members/${member.id}`;
            return (
              <li key={member.id} className="flex flex-col gap-4 p-4 md:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={detailHref}
                      className="text-base font-semibold text-foreground hover:text-primary hover:underline"
                    >
                      {member.name}
                    </Link>
                    {member.missedInARow >= 3 ? (
                      <Badge variant="destructive">
                        {member.missedInARow} missed in a row
                      </Badge>
                    ) : member.needsFollowUp ? (
                      <Badge variant="secondary">
                        {member.missedInARow} missed
                      </Badge>
                    ) : member.totalWeeks > 0 ? (
                      <Badge variant="outline">On track</Badge>
                    ) : null}
                  </div>

                  <Button variant="ghost" size="sm" asChild>
                    <Link href={detailHref}>
                      <span>View details</span>
                      <ChevronRight aria-hidden="true" className="size-4" />
                    </Link>
                  </Button>
                </div>

                <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <CalendarCheck
                      aria-hidden="true"
                      className="size-4 shrink-0"
                    />
                    <span>
                      Attendance:{' '}
                      <strong className="font-medium text-foreground">
                        {member.attendanceRate !== null
                          ? `${member.attendanceRate}%`
                          : '—'}
                      </strong>
                      {member.totalWeeks > 0
                        ? ` (${member.attendedWeeks}/${member.totalWeeks} wks)`
                        : ' (no closed weeks)'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-muted-foreground">
                    <BookOpen aria-hidden="true" className="size-4 shrink-0" />
                    <span>
                      Reading:{' '}
                      <strong className="font-medium text-foreground">
                        {member.tasksDone}/{member.totalTasks}
                      </strong>{' '}
                      tasks
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Flame
                      aria-hidden="true"
                      className={
                        member.readingStreak > 0
                          ? 'size-4 shrink-0 text-primary'
                          : 'size-4 shrink-0'
                      }
                    />
                    <span>
                      Streak:{' '}
                      <strong className="font-medium text-foreground">
                        {member.readingStreak}
                      </strong>{' '}
                      {member.readingStreak === 1 ? 'task' : 'tasks'}
                    </span>
                  </div>
                </div>

                <MemberOutreachActions
                  memberName={member.name}
                  telegramUsername={member.telegramUsername}
                  phone={member.phone}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
