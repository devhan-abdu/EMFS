'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  type DragEndEvent,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Archive,
  Check,
  Users,
  GripVertical,
  Loader2,
  MoreVertical,
  Trash2,
  BookOpen,
  CheckCircle2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import {
  archiveCatalogSlotAction,
  deleteBookAction,
  reorderBooksAction,
} from '@/actions/catalog';
import { AddBookForm } from '@/components/admin/catalog/add-book-form';
import { BookCoverThumb } from '@/components/catalog/book-cover-thumb';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type {
  CatalogBookItem,
  CatalogSlotGroup,
} from '@/lib/services/catalog/get-catalog';

type SortableSlot = CatalogSlotGroup & {
  id: string;
};

type BookSheetState = {
  book: CatalogBookItem;
};

type DeleteBookState = {
  book: CatalogBookItem;
};

function toSortableSlots(slots: CatalogSlotGroup[]): SortableSlot[] {
  return slots.map((slot) => ({
    ...slot,
    id: slot.book.id,
  }));
}

type CatalogSortableListProps = {
  slots: CatalogSlotGroup[];
};

export function CatalogSortableList({ slots }: CatalogSortableListProps) {
  const router = useRouter();
  const [items, setItems] = useState(() => toSortableSlots(slots));
  const [isPending, startTransition] = useTransition();
  const [bookSheet, setBookSheet] = useState<BookSheetState | null>(null);
  const [deleteBook, setDeleteBook] = useState<DeleteBookState | null>(null);
  const [archiveBook, setArchiveBook] = useState<DeleteBookState | null>(null);
  const [pendingRowId, setPendingRowId] = useState<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems(toSortableSlots(slots));
  }, [slots]);

  const pageSlotNumbers = slots.map((slot) => slot.slot).sort((a, b) => a - b);
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id || isPending) return;

    const oldIndex = items.findIndex((item) => item.id === active.id);
    const newIndex = items.findIndex((item) => item.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const previous = items;
    const next = arrayMove(items, oldIndex, newIndex);
    setItems(next);
    setPendingRowId(String(active.id));

    startTransition(async () => {
      const result = await reorderBooksAction(next.map((item) => item.id));
      setPendingRowId(null);
      if (result.ok) {
        toast.success('Reading order updated.');
        router.refresh();
        return;
      }

      setItems(previous);
      toast.error(result.errors[0]?.message ?? 'Failed to reorder books.');
    });
  }

  function confirmDeleteBook() {
    if (!deleteBook) return;
    const target = deleteBook;
    const { book } = target;
    setPendingRowId(book.id);
    startTransition(async () => {
      const result = await deleteBookAction({ bookId: book.id });
      setPendingRowId(null);
      setDeleteBook(null);
      if (result.ok) {
        toast.success(`Deleted ${book.title}.`);
        router.refresh();
      } else if (result.errors.some((error) => error.code === 'SLOT_IN_USE')) {
        setArchiveBook(target);
        toast.info('This slot is in use. Archive it to keep its history.');
      } else {
        toast.error(
          result.errors[0]?.message ?? `Failed to delete ${book.title}.`,
        );
      }
    });
  }

  function confirmArchiveSlot() {
    if (!archiveBook) return;
    const { book } = archiveBook;
    setPendingRowId(book.id);
    startTransition(async () => {
      const result = await archiveCatalogSlotAction({ bookId: book.id });
      setPendingRowId(null);
      setArchiveBook(null);
      if (result.ok) {
        toast.success(`Archived ${book.title}; task history is preserved.`);
        router.refresh();
      } else {
        toast.error(
          result.errors[0]?.message ?? `Failed to archive ${book.title}.`,
        );
      }
    });
  }

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={items.map((item) => item.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-4">
            {items.map((item, index) => (
              <SortableCatalogRow
                key={item.id}
                item={item}
                displaySlot={pageSlotNumbers[index] ?? item.slot}
                disabled={isPending}
                onEditBook={() => setBookSheet({ book: item.book })}
                onDeleteBook={() => setDeleteBook({ book: item.book })}
                onArchiveSlot={() => setArchiveBook({ book: item.book })}
                isRowPending={pendingRowId === item.id}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <Sheet
        open={bookSheet !== null}
        onOpenChange={(open) => {
          if (!open) setBookSheet(null);
        }}
      >
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-xl"
        >
          <SheetHeader>
            <SheetTitle>Edit book</SheetTitle>
            <SheetDescription>
              Update this program book without leaving the catalog.
            </SheetDescription>
          </SheetHeader>
          {bookSheet ? (
            <div className="px-4 pb-8">
              <AddBookForm
                key={bookSheet.book.id}
                bookId={bookSheet.book.id}
                embedded
                initialValues={bookSheet.book}
                onCancel={() => setBookSheet(null)}
                onSuccess={() => {
                  setBookSheet(null);
                  router.refresh();
                }}
              />
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={deleteBook !== null}
        onOpenChange={(open) => !open && setDeleteBook(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete book?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {deleteBook?.book.title}. This
              can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteBook}>
              Delete book
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={archiveBook !== null}
        onOpenChange={(open) => !open && setArchiveBook(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive catalog slot?</AlertDialogTitle>
            <AlertDialogDescription>
              {archiveBook?.book.title} will leave the active catalog.
              Curriculum, scheduled tasks, and member progress will be
              preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmArchiveSlot}>
              Archive slot
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function SortableCatalogRow({
  item,
  displaySlot,
  disabled,
  onEditBook,
  onDeleteBook,
  onArchiveSlot,
  isRowPending,
}: {
  item: SortableSlot;
  displaySlot: number;
  disabled: boolean;
  onEditBook: () => void;
  onDeleteBook: () => void;
  onArchiveSlot: () => void;
  isRowPending: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled: disabled || isRowPending });

  const book = item.book;
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <Card
      ref={setNodeRef}
      style={style}
      className={cn(
        'group relative rounded-2xl border border-border bg-card transition-all duration-150',
        'hover:border-primary/40 hover:shadow-xs',
        isDragging &&
          'z-20 scale-[1.01] border-primary/50 opacity-95 shadow-lg ring-2 ring-primary/20',
        (disabled || isRowPending) && !isDragging && 'opacity-65',
      )}
    >
      {/* Clickable link overlay to open the slot detail */}
      <Link
        href={`/admin/platform/catalog/${book.catalogSlotId}`}
        aria-label={`Open task bank for ${book.title}`}
        className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />

      <CardContent className="pointer-events-none relative z-10 flex flex-col gap-3.5 p-3.5 sm:flex-row sm:items-center sm:gap-5 sm:p-5">
        {/* Left: Drag Handle + Cover thumbnail */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
          {/* Drag Handle */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="pointer-events-auto relative z-10 size-8 shrink-0 cursor-grab rounded-lg text-muted-foreground/60 transition-colors hover:bg-muted hover:text-foreground active:cursor-grabbing touch-none"
            disabled={disabled || isRowPending}
            aria-label={`Drag to reorder slot ${displaySlot}`}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="size-4" />
          </Button>

          {/* Book Cover with subtle embedded slot badge */}
          <div className="relative shrink-0 overflow-hidden rounded-xl border border-border/70 shadow-2xs">
            <BookCoverThumb
              coverUrl={book.coverUrl}
              title={book.title}
              seed={book.id}
              sizes="96px"
              className="h-[104px] w-[74px] object-cover sm:h-[120px] sm:w-[86px]"
            />
            {/* Elegant corner pill over cover */}
            <div
              aria-hidden
              className="absolute left-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-md bg-background/90 px-1.5 font-mono text-[11px] font-bold tracking-tight text-foreground shadow-xs backdrop-blur-xs border border-border/60"
            >
              #{displaySlot}
            </div>
            <span className="sr-only">Slot {displaySlot}</span>
          </div>
        </div>

        {/* Center/Right: Book Details & Meta */}
        <div className="min-w-0 flex-1 space-y-2">
          {/* Top Line: Slot tag + Title + Actions */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-md bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
                  Slot #{displaySlot}
                </span>
                <h2 className="truncate text-base font-semibold text-foreground sm:text-lg">
                  {book.title}
                </h2>
              </div>

              {/* Author & Specs Chips */}
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                <span className="truncate font-medium text-foreground/80">
                  {book.author ?? 'Unknown author'}
                </span>
                <span className="text-muted-foreground/40">•</span>
                <span className="inline-flex items-center gap-1">
                  <BookOpen className="size-3 text-muted-foreground" />
                  {book.pageCount ? `${book.pageCount} pages` : 'Pages not set'}
                </span>
                <span className="text-muted-foreground/40">•</span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <CheckCircle2 className="size-3 text-muted-foreground" />
                  {book.tasksCount} tasks
                </span>
              </div>
            </div>

            {/* Row Actions Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger
                type="button"
                className="pointer-events-auto relative z-10 inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
                disabled={disabled || isRowPending}
                aria-label={`Actions for ${book.title}`}
              >
                {isRowPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <MoreVertical className="size-4" />
                )}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44 rounded-xl">
                <DropdownMenuItem
                  onClick={onEditBook}
                  className="cursor-pointer text-xs sm:text-sm"
                >
                  Edit book details
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={onArchiveSlot}
                  className="cursor-pointer text-xs sm:text-sm"
                >
                  <Archive className="mr-2 size-3.5" />
                  Archive slot
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={onDeleteBook}
                  className="cursor-pointer text-xs text-destructive focus:text-destructive sm:text-sm"
                >
                  <Trash2 className="mr-2 size-3.5" />
                  Delete book
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Bottom section: Currently read by cohorts */}
          <div className="border-t border-border/60 pt-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <Users className="size-3" /> Readers:
              </span>
              {book.currentReaders.length ? (
                book.currentReaders.map((reader) => {
                  const paceRange =
                    reader.minPages === reader.maxPages
                      ? `${reader.maxPages}`
                      : `${reader.minPages}–${reader.maxPages}`;
                  return (
                    <Badge
                      key={`${reader.batchName}-${reader.paceGroupName}`}
                      variant="secondary"
                      className="rounded-md border border-border/50 bg-surface-container px-2 py-0 text-[11px] font-normal"
                    >
                      <span className="font-medium text-foreground">
                        {reader.batchName}
                      </span>
                      <span className="ml-1 text-muted-foreground font-mono">
                        ({paceRange}pg)
                      </span>
                    </Badge>
                  );
                })
              ) : (
                <span className="text-xs text-muted-foreground/75">
                  No active reading batches
                </span>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
