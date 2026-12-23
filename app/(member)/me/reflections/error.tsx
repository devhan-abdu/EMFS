'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export default function ReflectionsError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Card className="card-soft">
      <CardContent className="space-y-4 p-6">
        <h2 className="font-display text-xl font-semibold text-foreground">
          Could not load reflections
        </h2>
        <p className="text-sm text-muted-foreground">
          Something went wrong while loading your reflections. Please try again.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={reset} className="min-h-11">
            Try again
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/me">Back to today</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
