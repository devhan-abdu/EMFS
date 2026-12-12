'use client';

import React from 'react';
import Image from 'next/image';
import RichTextEditor from '@/components/shared/rich-text-editor';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2 } from 'lucide-react';

export interface TaskStepEditorProps {
  initialContent?: string;
  imageUrl?: string | null;
  onSave?: (
    content: string,
    imageFile?: File | null,
  ) => Promise<boolean | void> | boolean | void;
  onCancel: () => void;
  allowImageChange?: boolean;
  nativeForm?: boolean;
  autoFocus?: boolean;
  readOnly?: boolean;
  saving?: boolean;
  subtitle?: string;
}

export function TaskStepEditor({
  initialContent = '',
  imageUrl,
  onSave,
  onCancel,
  allowImageChange = false,
  nativeForm = false,
  autoFocus = true,
  readOnly = false,
  saving = false,
  subtitle,
}: TaskStepEditorProps) {
  const [content, setContent] = React.useState(initialContent);
  const [imageFile, setImageFile] = React.useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = React.useState<string | null>(
    null,
  );
  const imagePreviewRef = React.useRef<string | null>(null);
  const imageInputId = React.useId();

  React.useEffect(() => {
    return () => {
      if (imagePreviewRef.current) {
        URL.revokeObjectURL(imagePreviewRef.current);
      }
    };
  }, []);

  function handleImageChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0] ?? null;
    if (imagePreviewRef.current) {
      URL.revokeObjectURL(imagePreviewRef.current);
    }

    imagePreviewRef.current = file ? URL.createObjectURL(file) : null;
    setImagePreviewUrl(imagePreviewRef.current);
    setImageFile(file);
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (content.trim() && !saving && !readOnly) {
        if (nativeForm) {
          e.currentTarget.closest('form')?.requestSubmit();
        } else {
          onSave?.(content, imageFile);
        }
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <div
      onKeyDown={handleKeyDown}
      className="space-y-4 rounded-lg border border-border bg-card p-4 transition-all focus-within:border-primary/50"
    >
      {nativeForm ? (
        <input type="hidden" name="content" value={content} />
      ) : null}
      {subtitle ? (
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          {subtitle}
        </p>
      ) : null}

      {(imagePreviewUrl ?? imageUrl) ? (
        <div className="relative max-h-48 w-full max-w-xs rounded-md overflow-hidden border border-border bg-muted/20">
          <Image
            src={imagePreviewUrl ?? imageUrl ?? ''}
            alt="Task step image preview"
            width={320}
            height={180}
            unoptimized
            className="object-contain w-full h-auto max-h-44"
          />
        </div>
      ) : null}

      {!readOnly && allowImageChange ? (
        <div className="space-y-2">
          <label
            htmlFor={imageInputId}
            className="text-sm font-medium text-foreground"
          >
            Task image
          </label>
          <Input
            id={imageInputId}
            type="file"
            name={nativeForm ? 'cover' : undefined}
            accept="image/*"
            disabled={saving}
            onChange={handleImageChange}
          />
        </div>
      ) : null}

      <div className="min-h-[120px]">
        <RichTextEditor
          value={content}
          onChange={setContent}
          readOnly={readOnly}
          autoFocus={autoFocus}
        />
      </div>

      {!readOnly ? (
        <div className="flex items-center justify-end gap-2 border-t border-border/60 pt-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type={nativeForm ? 'submit' : 'button'}
            size="sm"
            onClick={
              nativeForm ? undefined : () => onSave?.(content, imageFile)
            }
            disabled={saving || !content.trim()}
          >
            {saving ? (
              <>
                <Loader2 className="mr-2 size-3.5 animate-spin" />
                Saving...
              </>
            ) : (
              'Save'
            )}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
