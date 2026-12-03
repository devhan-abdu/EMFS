import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

const cardSlots = [1, 2, 3, 4, 5];
const readinessPills = [1, 2, 3, 4];

export default function CatalogLoading() {
  return (
    <div className="space-y-8" aria-label="Loading catalog" aria-busy="true">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-4 w-full max-w-2xl" />
          <Skeleton className="h-4 w-3/4 max-w-xl" />
        </div>
        <Skeleton className="h-10 w-32" />
      </div>

      <div className="grid gap-6 sm:grid-cols-3">
        {cardSlots.slice(0, 3).map((slot) => (
          <Card key={slot} className="card-soft">
            <CardContent className="space-y-3 p-6">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-10 w-16" />
              <Skeleton className="h-4 w-36" />
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="space-y-4">
        {cardSlots.map((slot) => (
          <Card key={slot} className="card-soft">
            <CardContent className="flex flex-col gap-4 p-4 md:flex-row md:items-center md:gap-6 md:p-6">
              <div className="flex items-center gap-4">
                <Skeleton className="size-10 shrink-0 rounded-md" />
                <div className="relative shrink-0">
                  <Skeleton className="h-28 w-20 rounded-xl md:h-32 md:w-24" />
                  <Skeleton className="absolute -left-4 -top-4 h-10 w-12 rounded-2xl" />
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <Skeleton className="h-6 w-48 max-w-full" />
                  <Skeleton className="size-8 shrink-0 rounded-md" />
                </div>
                <Skeleton className="h-4 w-64 max-w-full" />
                <Skeleton className="h-4 w-32" />

                <div className="space-y-2">
                  <Skeleton className="h-3 w-32" />
                  <div className="flex flex-wrap gap-2">
                    {readinessPills.map((pill) => (
                      <Skeleton key={pill} className="h-6 w-20 rounded-full" />
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Skeleton className="h-3 w-28" />
                  <div className="flex flex-wrap gap-2">
                    <Skeleton className="h-6 w-28 rounded-full" />
                    <Skeleton className="h-6 w-32 rounded-full" />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex items-center justify-center gap-2">
        <Skeleton className="size-9 rounded-md" />
        <Skeleton className="h-4 w-24" />
        <Skeleton className="size-9 rounded-md" />
      </div>
    </div>
  );
}
