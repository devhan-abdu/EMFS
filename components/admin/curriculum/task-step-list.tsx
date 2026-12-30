'use client';

import { useState } from 'react';
import { Pencil, X } from 'lucide-react';
import type { ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TaskStepEditor } from './task-step-editor';

export interface TaskStepItem {
  id: string;
  stepNumber: number;
  version: number;
  availableVersions?: number[];
  startPage: number;
  endPage: number;
  content: string;
  imageUrl?: string | null;
  scheduledDate?: string;
  publicationStatus?: 'draft' | 'published';
  deliveryStatus?: string | null;
  isBankStep?: boolean;
  bankStatus?: 'bank' | 'local_override';
}

export interface TaskStepListProps {
  steps: TaskStepItem[];
  canEdit?: boolean;
  allowImageChange?: boolean;
  onSaveStep?: (
    stepId: string,
    content: string,
    imageFile?: File | null,
  ) => Promise<boolean | void> | boolean | void;
  onSelectVersion?: (
    stepNumber: number,
    version: number,
  ) => Promise<
    | {
        ok: true;
        step: {
          id: string;
          version: number;
          startPage: number;
          endPage: number;
          content: string;
          imageUrl: string | null;
        };
      }
    | { ok: false; error: string }
  >;
  renderEditor?: (step: TaskStepItem, onClose: () => void) => ReactNode;
  savingStepId?: string | null;
  initialActiveId?: string | null;
}

export function TaskStepList({
  steps,
  canEdit = false,
  allowImageChange = false,
  onSaveStep,
  onSelectVersion,
  renderEditor,
  savingStepId,
  initialActiveId = null,
}: TaskStepListProps) {
  const [activeId, setActiveId] = useState<string | null>(initialActiveId);
  const [loadedVersions, setLoadedVersions] = useState<
    Record<number, TaskStepItem>
  >({});
  const [loadingStepNumber, setLoadingStepNumber] = useState<number | null>(
    null,
  );
  const [versionErrors, setVersionErrors] = useState<Record<number, string>>(
    {},
  );

  if (steps.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-muted-foreground border border-dashed rounded-lg">
        No task steps available for this pace tier yet.
      </div>
    );
  }

  return (
    <div className="w-full max-w-full space-y-4">
      {steps.map((baseStep) => {
        const overrideStep = loadedVersions[baseStep.stepNumber];
        const step =
          baseStep.isBankStep && overrideStep ? overrideStep : baseStep;
        const isOpen = activeId === baseStep.id;
        const isPublished = step.publicationStatus === 'published';
        const isPublishing =
          step.deliveryStatus === 'pending' ||
          step.deliveryStatus === 'sending';
        const canEditStep =
          canEdit &&
          !isPublished &&
          step.deliveryStatus !== 'sending' &&
          step.deliveryStatus !== 'sent';
        const versions = baseStep.availableVersions ?? [step.version];
        const showVersionSelect =
          baseStep.isBankStep &&
          versions.length > 1 &&
          Boolean(onSelectVersion);

        return (
          <div
            key={baseStep.id}
            className={`w-full max-w-full min-w-0 overflow-hidden rounded-xl border transition-all ${
              isOpen
                ? 'border-border bg-card shadow-sm'
                : 'border-border/80 bg-card hover:border-border hover:bg-muted/20'
            }`}
          >
            {/* Step Card Header */}
            <div
              onClick={() => setActiveId(isOpen ? null : baseStep.id)}
              className="flex w-full min-w-0 cursor-pointer items-center justify-between gap-4 p-4 select-none"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="text-sm font-semibold text-foreground tracking-tight truncate">
                  Step {step.stepNumber}
                </span>
                <span className="text-xs text-muted-foreground font-mono truncate">
                  Pages {step.startPage}–{step.endPage}
                  {step.scheduledDate ? ` · ${step.scheduledDate}` : ''}
                </span>
              </div>

              <div
                className="flex shrink-0 items-center gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="px-2 text-xs font-mono font-medium text-muted-foreground">
                  v{step.version}
                </span>

                {/* Status Badges */}
                {isPublished ? (
                  <Badge
                    variant="secondary"
                    className="h-6 px-2 text-xs font-normal"
                  >
                    Published
                  </Badge>
                ) : isPublishing ? (
                  <Badge
                    variant="outline"
                    className="h-6 px-2 text-xs font-normal"
                  >
                    Publishing
                  </Badge>
                ) : !step.isBankStep ? (
                  <Badge
                    variant="outline"
                    className="h-6 px-2 text-xs font-normal text-muted-foreground"
                  >
                    Draft
                  </Badge>
                ) : null}

                {step.bankStatus === 'local_override' ? (
                  <Badge variant="outline" className="h-6 px-2 text-xs">
                    Local override
                  </Badge>
                ) : step.bankStatus === 'bank' ? (
                  <Badge variant="outline" className="h-6 px-2 text-xs">
                    Bank task
                  </Badge>
                ) : null}

                {canEditStep && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 shrink-0 rounded-full"
                    onClick={() => setActiveId(isOpen ? null : baseStep.id)}
                    aria-label={isOpen ? 'Close editor' : 'Edit step'}
                  >
                    {isOpen ? (
                      <X className="size-3.5" />
                    ) : (
                      <Pencil className="size-3.5" />
                    )}
                  </Button>
                )}
              </div>
            </div>

            {isOpen && (
              <div className="space-y-4 px-4 pb-4 pt-2">
                {showVersionSelect ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`step-version-${baseStep.stepNumber}`}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Version
                    </label>
                    <select
                      id={`step-version-${baseStep.stepNumber}`}
                      value={step.version}
                      disabled={loadingStepNumber === baseStep.stepNumber}
                      className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground"
                      onChange={async (e) => {
                        const targetVersion = Number(e.target.value);
                        if (!onSelectVersion) return;
                        setLoadingStepNumber(baseStep.stepNumber);
                        setVersionErrors((prev) => {
                          const next = { ...prev };
                          delete next[baseStep.stepNumber];
                          return next;
                        });
                        const result = await onSelectVersion(
                          baseStep.stepNumber,
                          targetVersion,
                        );
                        setLoadingStepNumber(null);
                        if (!result.ok) {
                          setVersionErrors((prev) => ({
                            ...prev,
                            [baseStep.stepNumber]: result.error,
                          }));
                          return;
                        }
                        setLoadedVersions((prev) => ({
                          ...prev,
                          [baseStep.stepNumber]: {
                            ...baseStep,
                            id: result.step.id,
                            version: result.step.version,
                            startPage: result.step.startPage,
                            endPage: result.step.endPage,
                            content: result.step.content,
                            imageUrl: result.step.imageUrl,
                          },
                        }));
                      }}
                    >
                      {versions.map((ver) => (
                        <option key={ver} value={ver}>
                          v{ver}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                {versionErrors[baseStep.stepNumber] ? (
                  <p role="alert" className="text-xs text-destructive">
                    {versionErrors[baseStep.stepNumber]}
                  </p>
                ) : null}
                <div className="space-y-2">
                  {renderEditor && canEditStep ? (
                    renderEditor(step, () => setActiveId(null))
                  ) : (
                    <TaskStepEditor
                      initialContent={step.content}
                      imageUrl={step.imageUrl}
                      readOnly={!canEditStep}
                      allowImageChange={allowImageChange}
                      saving={savingStepId === step.id}
                      onSave={async (newContent, imageFile) => {
                        const saved = await onSaveStep?.(
                          step.id,
                          newContent,
                          imageFile,
                        );
                        if (saved !== false) setActiveId(null);
                      }}
                      onCancel={() => setActiveId(null)}
                      subtitle={`Step ${step.stepNumber} · Pages ${step.startPage}–${step.endPage}`}
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
