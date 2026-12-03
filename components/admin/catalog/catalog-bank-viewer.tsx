'use client';

import Image from 'next/image';
import { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  FileText,
  Image as ImageIcon,
  Search,
  X,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type {
  CatalogCurriculumStep,
  CatalogSlotDetail,
} from '@/lib/services/catalog/get-catalog-slot';

export function CatalogBankViewer({ catalog }: { catalog: CatalogSlotDetail }) {
  const [query, setQuery] = useState('');
  const [selectedPace, setSelectedPace] = useState<string>(
    String(catalog.paceOptions[0]?.paceSize ?? ''),
  );
  const activePace = catalog.paceOptions.some(
    ({ paceSize }) => String(paceSize) === selectedPace,
  )
    ? selectedPace
    : String(catalog.paceOptions[0]?.paceSize ?? '');

  const stepsByPace = useMemo(
    () =>
      new Map(
        catalog.paceOptions.map(({ paceSize }) => [
          paceSize,
          catalog.steps.filter((step) => step.paceSize === paceSize),
        ]),
      ),
    [catalog.paceOptions, catalog.steps],
  );

  const normalizedQuery = query.trim().toLocaleLowerCase();

  function filterSteps(steps: CatalogCurriculumStep[]) {
    if (!normalizedQuery) return steps;
    return steps.filter((step) =>
      [
        step.stepNumber,
        step.version,
        step.startPage,
        step.endPage,
        step.sourceBatchName,
        step.content,
      ]
        .join(' ')
        .toLocaleLowerCase()
        .includes(normalizedQuery),
    );
  }

  const activePaceNum = Number(activePace);
  const activePaceOption = catalog.paceOptions.find(
    ({ paceSize }) => paceSize === activePaceNum,
  );
  const activeTotal = stepsByPace.get(activePaceNum)?.length ?? 0;
  const activeFilteredCount = filterSteps(
    stepsByPace.get(activePaceNum) ?? [],
  ).length;

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-mono text-xs tracking-tight">
            Slot #{catalog.slot}
          </Badge>
          {catalog.archived ? (
            <Badge variant="secondary">Archived</Badge>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          {catalog.paceOptions.length
            ? normalizedQuery
              ? `Showing ${activeFilteredCount} of ${activeTotal} steps`
              : `${activeTotal} ${activeTotal === 1 ? 'step' : 'steps'} in ${activePaceOption?.label ?? 'pace'} pace`
            : 'No task bank paces configured'}
        </p>
      </div>

      {catalog.paceOptions.length ? (
        <Tabs
          value={activePace}
          onValueChange={setSelectedPace}
          className="min-w-0 space-y-4"
        >
          <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
            {/* Pace tabs: one row, no wrapping, scrolls sideways if it ever overflows */}
            <div className="-mx-1 min-w-0 overflow-x-auto px-1 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0 lg:pb-0 [&::-webkit-scrollbar]:hidden">
              <TabsList className="inline-flex h-auto w-full min-w-max items-center gap-1 rounded-xl border border-border/80 bg-surface-container p-1 lg:w-auto">
                {catalog.paceOptions.map(({ paceSize, label }) => (
                  <TabsTrigger
                    key={paceSize}
                    value={String(paceSize)}
                    className="h-8 flex-1 shrink-0 whitespace-nowrap rounded-lg border border-transparent px-3 text-center text-xs font-medium leading-none text-muted-foreground transition-all hover:text-foreground data-[state=active]:border-border data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs sm:h-9 sm:px-4 sm:text-sm lg:flex-none"
                  >
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            {/* Search: full width until large screens, then a fixed comfortable width */}
            <div className="relative w-full min-w-0 lg:w-80 lg:shrink-0 xl:w-96">
              <label htmlFor="catalog-step-search" className="sr-only">
                Filter task bank
              </label>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="catalog-step-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search steps, pages, or keywords"
                className="h-10 w-full truncate rounded-xl bg-card pl-9 pr-9 text-sm shadow-2xs placeholder:truncate [&::-webkit-search-cancel-button]:hidden"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>
          </div>

          {catalog.paceOptions.map(({ paceSize, label }) => {
            const steps = filterSteps(stepsByPace.get(paceSize) ?? []);
            return (
              <TabsContent
                key={paceSize}
                value={String(paceSize)}
                className="mt-0 min-w-0"
              >
                {steps.length ? (
                  <div className="space-y-2.5">
                    {steps.map((step) => (
                      <CatalogStepCard key={step.id} step={step} />
                    ))}
                  </div>
                ) : (
                  <Card className="border-dashed bg-surface-2/60 shadow-none">
                    <CardContent className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                      <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                        <BookOpen className="size-5" />
                      </div>
                      <p className="text-sm font-medium text-foreground">
                        {normalizedQuery
                          ? 'No matching task steps'
                          : `No tasks for ${label} in the bank yet`}
                      </p>
                      <p className="max-w-sm text-xs text-muted-foreground sm:text-sm">
                        {normalizedQuery
                          ? 'Try another step number, page range, source batch, or keyword.'
                          : 'Steps authored for this pace will appear here.'}
                      </p>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>
            );
          })}
        </Tabs>
      ) : (
        <Card className="border-dashed bg-surface-2/60 shadow-none">
          <CardContent className="flex flex-col items-center gap-2 px-6 py-12 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <BookOpen className="size-5" />
            </div>
            <p className="text-sm font-medium text-foreground">
              No pace groups configured
            </p>
            <p className="max-w-sm text-xs text-muted-foreground sm:text-sm">
              Task bank tabs will appear when pace groups or curriculum steps
              are added for this catalog slot.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function CatalogStepCard({ step }: { step: CatalogCurriculumStep }) {
  return (
    <details className="group overflow-hidden rounded-xl border border-border bg-card shadow-2xs transition-colors open:border-primary/35">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 p-3.5 transition-colors hover:bg-surface-2 sm:items-center sm:px-4 sm:py-3.5 [&::-webkit-details-marker]:hidden">
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent font-mono text-xs font-medium text-accent-foreground">
              {String(step.stepNumber).padStart(2, '0')}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                Step {step.stepNumber}
              </p>
              <p className="font-mono text-xs text-muted-foreground">
                pp. {step.startPage}–{step.endPage}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pl-11 sm:justify-end sm:pl-0">
            <Badge
              variant="secondary"
              className="max-w-full truncate font-normal text-secondary-foreground"
              title={step.sourceBatchName ?? 'Admin authored'}
            >
              {step.sourceBatchName ?? 'Admin authored'}
            </Badge>
            <Badge variant="outline" className="font-mono text-[11px]">
              v{step.version}
            </Badge>
            {step.imageUrl ? (
              <Badge
                variant="outline"
                className="gap-1 text-[11px] text-muted-foreground"
              >
                <ImageIcon className="size-3" />
                Image
              </Badge>
            ) : null}
          </div>
        </div>

        <ChevronDown className="mt-2 size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180 sm:mt-0" />
      </summary>

      <div className="min-w-0 border-t border-border bg-surface-2/50 p-4 sm:p-5">
        <div
          className={
            step.imageUrl
              ? 'grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(240px,340px)] lg:items-start'
              : 'min-w-0 space-y-4'
          }
        >
          <section className="min-w-0 space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              <FileText className="size-3.5" />
              Telegram-ready preview
            </h3>
            <div
              className="min-w-0 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-border/70 bg-card p-4 text-sm leading-relaxed text-foreground [&_a]:break-all [&_a]:underline [&_a]:underline-offset-2 [&_a]:hover:text-primary [&_blockquote]:border-l-2 [&_blockquote]:border-primary/40 [&_blockquote]:pl-3.5 [&_blockquote]:text-muted-foreground [&_pre]:max-w-full [&_pre]:overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: step.previewHtml }}
            />
          </section>

          {step.imageUrl ? (
            <section className="min-w-0 max-w-full space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <ImageIcon className="size-3.5" />
                Task image
              </h3>
              <TaskImage
                src={step.imageUrl}
                alt={`Task image for step ${step.stepNumber}`}
              />
            </section>
          ) : null}
        </div>
      </div>
    </details>
  );
}

function TaskImage({ src, alt }: { src: string; alt: string }) {
  const [aspectRatio, setAspectRatio] = useState(1);

  return (
    <div
      className="relative max-h-[70vh] w-full overflow-hidden rounded-lg border border-border bg-card"
      style={{ aspectRatio }}
    >
      <Image
        src={src}
        alt={alt}
        fill
        sizes="(max-width: 1024px) 100vw, 340px"
        unoptimized
        className="object-contain"
        onLoad={(event) => {
          const { naturalWidth, naturalHeight } = event.currentTarget;
          if (naturalHeight > 0) setAspectRatio(naturalWidth / naturalHeight);
        }}
      />
    </div>
  );
}
