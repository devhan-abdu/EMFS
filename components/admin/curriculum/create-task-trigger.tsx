'use client';

import React, { useState } from 'react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Plus } from 'lucide-react';
import { TaskStepEditor } from './task-step-editor';

export interface CreateTaskTriggerProps {
  title: string;
  initialContent?: string;
  imageUrl?: string | null;
  onSave?: (
    content: string,
    imageFile?: File | null,
  ) => Promise<boolean | void> | boolean | void;
  renderEditor?: (onClose: () => void) => ReactNode;
  allowImageChange?: boolean;
  saving?: boolean;
}

export function CreateTaskTrigger({
  title,
  initialContent = '',
  imageUrl,
  onSave,
  renderEditor,
  allowImageChange = false,
  saving = false,
}: CreateTaskTriggerProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="w-full">
      {!isOpen ? (
        <Button
          type="button"
          size="sm"
          onClick={() => setIsOpen(true)}
          className="gap-2"
        >
          <Plus className="size-4" />
          {title}
        </Button>
      ) : null}

      {/* Desktop inline row */}
      {isOpen ? (
        <div className="my-4 hidden md:block">
          {renderEditor ? (
            renderEditor(() => setIsOpen(false))
          ) : onSave ? (
            <TaskStepEditor
              initialContent={initialContent}
              imageUrl={imageUrl}
              subtitle={title}
              allowImageChange={allowImageChange}
              saving={saving}
              onSave={async (content, imageFile) => {
                const saved = await onSave(content, imageFile);
                if (saved !== false) setIsOpen(false);
              }}
              onCancel={() => setIsOpen(false)}
            />
          ) : null}
        </div>
      ) : null}

      {/* Mobile Bottom Sheet Drawer */}
      <div className="md:hidden">
        <Drawer open={isOpen} onOpenChange={setIsOpen}>
          <DrawerContent className="flex max-h-[90dvh] flex-col p-4">
            <DrawerHeader className="shrink-0 p-0 pb-4">
              <DrawerTitle className="text-base font-semibold">
                {title}
              </DrawerTitle>
            </DrawerHeader>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {renderEditor ? (
                renderEditor(() => setIsOpen(false))
              ) : onSave ? (
                <TaskStepEditor
                  initialContent={initialContent}
                  imageUrl={imageUrl}
                  allowImageChange={allowImageChange}
                  saving={saving}
                  onSave={async (content, imageFile) => {
                    const saved = await onSave(content, imageFile);
                    if (saved !== false) setIsOpen(false);
                  }}
                  onCancel={() => setIsOpen(false)}
                />
              ) : null}
            </div>
          </DrawerContent>
        </Drawer>
      </div>
    </div>
  );
}
