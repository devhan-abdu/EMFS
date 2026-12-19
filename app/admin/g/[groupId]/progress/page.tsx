import { PageHeader } from '@/components/shared/page-layout';
import { Card, CardContent } from '@/components/ui/card';

export default function PaceGroupProgressPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Milestone 4"
        title="Progress"
        description="The group pacing view and book-by-book roadmap will be introduced after this workspace shell is reviewed."
      />
      <Card className="card-soft">
        <CardContent className="py-6">
          <p className="text-sm text-muted-foreground">
            This section is intentionally not implemented in Milestone 1.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
