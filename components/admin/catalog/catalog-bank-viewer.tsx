'use client';

import { useMemo, useState, useTransition } from 'react';
import { BookOpen, Search, X } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { CatalogSlotDetail } from '@/lib/services/catalog/get-catalog-slot';
import {
  TaskStepList,
  type TaskStepItem,
} from '@/components/admin/curriculum/task-step-list';
import { CreateTaskTrigger } from '@/components/admin/curriculum/create-task-trigger';

export interface CatalogBankViewerProps {
  catalog: CatalogSlotDetail;
  onSaveStep?: (stepId: string, content: string) => Promise<void> | void;
  onCreateTask?: (content: string, paceSize: number) => Promise<void> | void;
}

export function CatalogBankViewer({
  catalog,
  onSaveStep,
  onCreateTask,
}: CatalogBankViewerProps) {
  const [isPending, startTransition] = useTransition();
  const [savingStepId, setSavingStepId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selectedPace, setSelectedPace] = useState(
    String(catalog.paceOptions[0]?.paceSize ?? ''),
  );
  const defaultPaceSize = catalog.paceOptions[0]?.paceSize ?? 10;
  const defaultPaceLabel =
    catalog.paceOptions[0]?.label ?? `${defaultPaceSize} pages/day`;
  const activePace = catalog.paceOptions.some(
    ({ paceSize }) => String(paceSize) === selectedPace,
  )
    ? selectedPace
    : String(catalog.paceOptions[0]?.paceSize ?? '');
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const activeSteps = useMemo(
    () => catalog.steps.filter((step) => String(step.paceSize) === activePace),
    [activePace, catalog.steps],
  );
  const steps: TaskStepItem[] = useMemo(
    () =>
      activeSteps
        .filter((step) => {
          if (!normalizedQuery) return true;
          return [
            step.stepNumber,
            step.version,
            step.startPage,
            step.endPage,
            step.sourceBatchName,
            step.content,
          ]
            .join(' ')
            .toLocaleLowerCase()
            .includes(normalizedQuery);
        })
        .map((step) => ({
          id: step.id,
          stepNumber: step.stepNumber,
          version: step.version,
          startPage: step.startPage,
          endPage: step.endPage,
          content: step.content,
          imageUrl: step.imageUrl,
          isBankStep: true,
        })),
    [activeSteps, normalizedQuery],
  );

  async function handleSaveStep(stepId: string, newContent: string) {
    setSavingStepId(stepId);
    try {
      if (onSaveStep) {
        await onSaveStep(stepId, newContent);
      }
    } finally {
      setSavingStepId(null);
    }
  }

  async function handleCreateTask(newContent: string) {
    startTransition(async () => {
      if (onCreateTask) {
        await onCreateTask(newContent, defaultPaceSize);
      }
    });
  }

  const activePaceOption = catalog.paceOptions.find(
    ({ paceSize }) => String(paceSize) === activePace,
  );
  const canEdit = !catalog.archived && Boolean(onSaveStep);
  const canCreateTask = !catalog.archived && Boolean(onCreateTask);

  return (
    <div className="min-w-0 w-full max-w-full space-y-4">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-mono text-xs tracking-tight">
            Slot #{catalog.slot}
          </Badge>
          {catalog.archived ? (
            <Badge variant="secondary">Archived</Badge>
          ) : null}
          <span className="ml-2 text-xs text-muted-foreground">
            {catalog.steps.length}{' '}
            {catalog.steps.length === 1 ? 'step' : 'steps'} in bank
          </span>
        </div>

        {canCreateTask ? (
          <CreateTaskTrigger
            title={`Create Pioneer Task (Slot #${catalog.slot} · ${defaultPaceLabel})`}
            onSave={handleCreateTask}
            saving={isPending}
          />
        ) : null}
      </div>

      {catalog.paceOptions.length > 0 ? (
        <Tabs
          value={activePace}
          onValueChange={setSelectedPace}
          className="min-w-0 space-y-4"
        >
          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,24rem)] lg:items-center">
            <div className="min-w-0 max-w-full overflow-x-auto overscroll-x-contain pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <TabsList className="inline-flex h-auto w-max min-w-max items-center gap-2 rounded-xl border border-border/80 bg-surface-container p-2">
                {catalog.paceOptions.map(({ paceSize, label }) => (
                  <TabsTrigger
                    key={paceSize}
                    value={String(paceSize)}
                    className="h-9 shrink-0 whitespace-nowrap rounded-lg border border-transparent px-4 text-center text-xs font-medium leading-none text-muted-foreground transition-all hover:text-foreground data-[state=active]:border-border data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs sm:text-sm"
                  >
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            <div className="relative min-w-0 w-full lg:max-w-96">
              <label htmlFor="catalog-step-search" className="sr-only">
                Filter task bank
              </label>
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="catalog-step-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search steps, pages, or keywords"
                className="h-10 w-full min-w-0 truncate rounded-xl bg-card pl-10 pr-10 text-sm shadow-2xs placeholder:truncate [&::-webkit-search-cancel-button]:hidden"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              ) : null}
            </div>
          </div>

          <TabsContent value={activePace} className="mt-0 min-w-0">
            {steps.length > 0 ? (
              <div className="min-w-0 space-y-4">
                <p className="text-xs text-muted-foreground">
                  {normalizedQuery
                    ? `Showing ${steps.length} of ${activeSteps.length} steps`
                    : `${activeSteps.length} ${
                        activeSteps.length === 1 ? 'step' : 'steps'
                      } in ${activePaceOption?.label ?? 'this pace'} pace`}
                </p>
                <TaskStepList
                  steps={steps}
                  canEdit={canEdit}
                  onSaveStep={handleSaveStep}
                  savingStepId={savingStepId}
                />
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
                      : `No tasks for ${
                          activePaceOption?.label ?? 'this pace'
                        } in the bank yet`}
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
