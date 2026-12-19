import { useState } from 'react';
import { Check, LockKeyhole, Send, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAdminStore } from '@/lib/curriculum/admin-store';
import { useMember, MEMBER_WEEK } from '@/lib/member/store';
import { reflectionAttendance } from '@/lib/member/rules';
import { MemberHeading, ReflectionEntry } from './shared';
import { ReflectionEditor } from './reflection-editor';
export function MemberReflections() {
  const { reflections, readToday } = useMember();
  const { books } = useAdminStore();
  const [filter, setFilter] = useState('all');
  const [book, setBook] = useState('all');
  const [preview, setPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const submitted = reflectionAttendance(reflections, MEMBER_WEEK);
  const list = reflections.filter(
    (item) =>
      (filter === 'all' || item.visibility === filter) &&
      (book === 'all' || item.bookId === book),
  );
  const report = `Weekly attendance · Muhammed Ahmed\nBatch 4 · 10-page group\n30 November – 4 December\nReading: ${readToday ? 5 : 4}/5 days\nWeekly reflection: ${submitted ? 'Submitted' : 'Pending'}\nThe Sealed Nectar`;
  return (
    <>
      <MemberHeading
        eyebrow="Personal journal & weekly attendance"
        title="My reflections"
        action={<ReflectionEditor />}
      />
      <section className="mb-8 border-y border-border py-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-muted-foreground">
              This week · 30 Nov – 4 Dec
            </p>
            <h2 className="mt-2 font-display text-xl font-semibold">
              {submitted
                ? 'Your reflection is in'
                : 'Pause. Reflect. Carry it forward.'}
            </h2>
            <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              {submitted && <Check className="size-3 text-teal-foreground" />}
              {submitted
                ? 'Reflection attendance recorded'
                : 'Weekly reflection not submitted'}{' '}
              · {readToday ? 5 : 4}/5 read marks
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!submitted && (
              <ReflectionEditor weekly label="Weekly reflection" />
            )}
            <Button
              variant="outline"
              onClick={() => {
                setPreview(true);
                setCopied(false);
              }}
            >
              <Send />
              Telegram report preview
            </Button>
          </div>
        </div>
      </section>
      <div className="mb-4 flex flex-wrap justify-between gap-3">
        <div className="flex gap-1">
          {[
            { id: 'all', label: 'All', icon: null },
            { id: 'private', label: 'Private', icon: LockKeyhole },
            { id: 'public', label: 'Public', icon: Send },
          ].map((item) => (
            <Button
              key={item.id}
              size="sm"
              variant={filter === item.id ? 'secondary' : 'ghost'}
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
            >
              {item.icon && <item.icon />}
              {item.label}
            </Button>
          ))}
        </div>
        <Select value={book} onValueChange={setBook}>
          <SelectTrigger
            aria-label="Filter reflections by book"
            className="w-full sm:w-60"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All books</SelectItem>
            {books.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {item.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="border-t border-border">
        {list.map((reflection) => (
          <ReflectionEntry key={reflection.id} reflection={reflection} />
        ))}
        {!list.length && (
          <p className="py-14 text-center text-sm text-muted-foreground">
            No reflections here yet.
          </p>
        )}
      </div>
      <Dialog open={preview} onOpenChange={setPreview}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Weekly report preview</DialogTitle>
            <DialogDescription>
              Batch 4 · 10-page Telegram group · Nothing sent automatically
            </DialogDescription>
          </DialogHeader>
          <p className="whitespace-pre-wrap border-y border-border py-5 text-sm leading-8">
            {report}
          </p>
          <Button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(report);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? 'Report copied' : 'Copy report for Telegram'}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
