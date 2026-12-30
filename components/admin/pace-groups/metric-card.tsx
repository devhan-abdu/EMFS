import { Card, CardContent } from '@/components/ui/card';

export function MetricCard({
  icon,
  label,
  value,
  footer,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  footer?: React.ReactNode;
}) {
  return (
    <Card className="card-soft h-full min-w-0">
      <CardContent className="flex h-full flex-col justify-between gap-2.5 p-3 sm:gap-3 sm:p-4 md:p-5">
        <div className="flex items-start gap-2 text-muted-foreground sm:items-center sm:gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent text-primary sm:size-9 sm:rounded-xl [&>svg]:size-3.5 sm:[&>svg]:size-4">
            {icon}
          </span>
          <p className="min-w-0 line-clamp-2 text-[11px] font-medium leading-tight text-muted-foreground sm:text-xs sm:uppercase sm:tracking-wide">
            {label}
          </p>
        </div>

        <div className="min-w-0 space-y-1">
          <p className="font-display text-lg font-semibold leading-tight tracking-tight tabular-nums text-foreground sm:text-xl md:text-2xl">
            {value}
          </p>
          {footer ? (
            <div className="text-[11px] leading-snug text-muted-foreground sm:text-xs">
              {footer}
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
