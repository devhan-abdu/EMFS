'use client';

import { useState } from 'react';
import { Layers, Users } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

export type ScopeOption = {
  id: string; // 'all' or paceGroupId
  label: string;
};

interface ScopeSelectorProps {
  scopes: ScopeOption[];
  activeScopeId: string;
  onScopeChange: (scopeId: string) => void;
  isDirty?: boolean;
}

export function ScopeSelector({
  scopes,
  activeScopeId,
  onScopeChange,
  isDirty = false,
}: ScopeSelectorProps) {
  const [pendingScopeId, setPendingScopeId] = useState<string | null>(null);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);

  const handleSelect = (scopeId: string) => {
    if (scopeId === activeScopeId) return;

    if (isDirty) {
      setPendingScopeId(scopeId);
      setShowConfirmDialog(true);
    } else {
      onScopeChange(scopeId);
    }
  };

  const handleConfirmDiscard = () => {
    if (pendingScopeId) {
      onScopeChange(pendingScopeId);
      setPendingScopeId(null);
    }
    setShowConfirmDialog(false);
  };

  const handleCancelSwitch = () => {
    setPendingScopeId(null);
    setShowConfirmDialog(false);
  };

  return (
    <>
      <div className="min-w-0 space-y-2">
        <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          Settings & view scope
        </p>
        <div className="flex flex-wrap gap-2">
          {scopes.map((scope) => {
            const isActive = scope.id === activeScopeId;
            const isAll = scope.id === 'all';

            return (
              <button
                key={scope.id}
                type="button"
                onClick={() => handleSelect(scope.id)}
                className={cn(
                  'inline-flex max-w-full min-w-0 items-center gap-2 rounded-lg border px-4 py-2 text-left text-sm font-medium break-words transition-colors',
                  isActive
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-card-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                {isAll ? (
                  <Layers className="size-4 shrink-0" />
                ) : (
                  <Users className="size-4 shrink-0" />
                )}
                <span className="min-w-0 break-words">{scope.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AlertDialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unsaved changes</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved edits in your schedule settings. Switching scope
              will discard these unsaved modifications.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCancelSwitch}>
              Keep editing
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={handleConfirmDiscard}
            >
              Discard and switch
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
