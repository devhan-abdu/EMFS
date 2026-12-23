import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function ReflectionsLoading() {
  return (
    <div className="space-y-8 pb-8">
      <div className="space-y-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>

      <div className="flex flex-wrap justify-between gap-4">
        <div className="flex gap-2">
          <Skeleton className="h-10 w-16" />
          <Skeleton className="h-10 w-20" />
          <Skeleton className="h-10 w-20" />
        </div>
        <Skeleton className="h-10 w-56" />
      </div>

      <div className="space-y-4">
        {[1, 2, 3].map((item) => (
          <Card key={item} className="card-soft">
            <CardContent className="space-y-4 p-6">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-6 w-64" />
              <Skeleton className="h-16 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
