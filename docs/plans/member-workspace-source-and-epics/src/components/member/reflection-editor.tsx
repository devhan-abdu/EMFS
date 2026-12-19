import { useState } from 'react';
import { LockKeyhole, Send, Check, PenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  useMember,
  ACTIVE_BOOK_ID,
  MEMBER_DATE,
  MEMBER_WEEK,
} from '@/lib/member/store';
import { useAdminStore } from '@/lib/curriculum/admin-store';
import type { ReflectionVisibility } from '@/lib/member/rules';
export function ReflectionEditor({
  bookId = ACTIVE_BOOK_ID,
  weekly = false,
  label = 'Write reflection',
}: {
  bookId?: string;
  weekly?: boolean;
  label?: string;
}) {
  const { saveReflection } = useMember();
  const { books } = useAdminStore();
  const [open, setOpen] = useState(false);
  const [selectedBook, setSelectedBook] = useState(bookId);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [visibility, setVisibility] = useState<ReflectionVisibility>('private');
  const [scheduledFor, setScheduledFor] = useState('');
  const [saved, setSaved] = useState(false);
  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
          setSaved(false);
        }}
      >
        <PenLine />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {weekly ? "This week's reflection" : 'A thought worth keeping'}
            </DialogTitle>
            <DialogDescription>
              {weekly
                ? '30 November – 4 December · Batch 4, 10-page group'
                : 'My personal reading journal'}
            </DialogDescription>
          </DialogHeader>
          {saved ? (
            <div className="py-8 text-center">
              <Check className="mx-auto mb-4 size-8 text-teal-foreground" />
              <p className="font-semibold">Reflection saved</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {visibility === 'private'
                  ? 'Private · Only visible to you'
                  : 'Public sharing preview · Nothing sent to Telegram'}
              </p>
              <Button
                className="mt-6"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Done
              </Button>
            </div>
          ) : (
            <form
              className="space-y-5"
              onSubmit={(event) => {
                event.preventDefault();
                saveReflection({
                  id: crypto.randomUUID(),
                  bookId: selectedBook,
                  title: title.trim(),
                  text: text.trim(),
                  date: MEMBER_DATE,
                  week: weekly ? MEMBER_WEEK : null,
                  visibility,
                  scheduledFor:
                    visibility === 'public' && scheduledFor
                      ? scheduledFor
                      : null,
                });
                setSaved(true);
                setTitle('');
                setText('');
              }}
            >
              <div className="space-y-2">
                <Label>Book</Label>
                <Select value={selectedBook} onValueChange={setSelectedBook}>
                  <SelectTrigger aria-label="Reflection book">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {books.map((book) => (
                      <SelectItem key={book.id} value={book.id}>
                        {book.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="reflection-title">Title</Label>
                <Input
                  id="reflection-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="What stayed with you?"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reflection-text">My reflection</Label>
                <Textarea
                  id="reflection-text"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  className="min-h-36 leading-7"
                  placeholder="A lesson, a question, or something to practise…"
                  required
                />
              </div>
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Visibility</legend>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    aria-pressed={visibility === 'private'}
                    variant={visibility === 'private' ? 'secondary' : 'outline'}
                    onClick={() => {
                      setVisibility('private');
                      setScheduledFor('');
                    }}
                  >
                    <LockKeyhole />
                    Only me
                  </Button>
                  <Button
                    type="button"
                    aria-pressed={visibility === 'public'}
                    variant={visibility === 'public' ? 'secondary' : 'outline'}
                    onClick={() => setVisibility('public')}
                  >
                    <Send />
                    Public
                  </Button>
                </div>
              </fieldset>
              {visibility === 'public' && (
                <div className="space-y-2">
                  <Label htmlFor="share-time">
                    Group posting time (EAT) · optional
                  </Label>
                  <Input
                    id="share-time"
                    type="datetime-local"
                    min="2026-12-05T00:00"
                    value={scheduledFor}
                    onChange={(event) => setScheduledFor(event.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Telegram sharing preview only · Not scheduled for delivery
                  </p>
                </div>
              )}
              {weekly && (
                <p className="border-t border-border pt-3 text-xs text-muted-foreground">
                  Your weekly submission records reflection attendance. Private
                  reflections stay private.
                </p>
              )}
              <Button
                className="w-full"
                type="submit"
                disabled={!title.trim() || !text.trim()}
              >
                <Check />
                Save reflection
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
