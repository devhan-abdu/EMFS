import { BookOpen, CalendarDays, Layers, Plus, Users } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/shared/page-layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { getAdminBatches } from '@/lib/services/workspace/platform-overview';
import { requireSuperAdmin } from '@/lib/auth/authorize';

import type { Metadata } from 'next';
import { StatusBadge } from '@/components/admin/shell/status-badge';

export const metadata: Metadata = {
  title: 'Batches — EMFSC Book Shelf Admin',
  description:
    'Create and manage EMFSC reading batches, cohort capacity, pace groups and registration windows.',
  openGraph: {
    title: 'Batches — EMFSC Book Shelf Admin',
    description: 'Manage reading cohorts, capacity and registration windows.',
  },
};

export default async function BatchesPage() {
  const user = await requireSuperAdmin();
  const batches = await getAdminBatches(user);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Cohorts"
        title="Batches"
        actions={
          <Button asChild>
            <Link href="/admin/platform/batches/new">
              <Plus className="size-4" />
              Create batch
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {batches.map((batch) => (
          <Card
            key={batch.id}
            className="card-soft hover:bg-accent/20 transition-colors"
          >
            <Link href={`/admin/b/${batch.id}`} className="block">
              <CardContent className="space-y-4 p-4">
                <div className="flex items-start justify-between gap-4">
                  <p className="font-medium text-foreground">{batch.name}</p>
                  <StatusBadge
                    status={
                      batch.registrationOpen
                        ? 'open'
                        : batch.startDate
                          ? 'running'
                          : 'draft'
                    }
                  />
                </div>

                <Progress
                  value={(batch.enrolled / batch.maxMembers) * 100}
                  className="h-2"
                />

                <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-2">
                    <Users className="size-4" />
                    {batch.enrolled}/{batch.maxMembers}
                  </span>

                  <span className="flex items-center gap-2">
                    <Layers className="size-4" />
                    {batch.paceGroupCount} pace groups
                  </span>
                  <span className="flex items-center gap-2">
                    <CalendarDays className="size-4" />
                    {batch.startDate ?? 'Not set'}
                  </span>

                  <span className="flex items-center gap-2">
                    <BookOpen className="size-4" />
                    {batch.readingDays.length} days/wk
                  </span>
                </div>
              </CardContent>
            </Link>
          </Card>
        ))}
      </div>
    </div>
  );
}
