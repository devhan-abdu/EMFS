import { useState } from 'react';
import {
  CalendarDays,
  Video,
  ArrowRightLeft,
  Clock,
  Check,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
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
import { useMember } from '@/lib/member/store';
import { MemberHeading, SectionHeading } from './shared';
export function MemberGroup() {
  const { groups, batches } = useAdminStore();
  const { requests, requestMove } = useMember();
  const [move, setMove] = useState(false);
  const [join, setJoin] = useState(false);
  const [group, setGroup] = useState('');
  const [note, setNote] = useState('');
  const [preference, setPreference] = useState('');
  const [sent, setSent] = useState(false);
  return (
    <>
      <MemberHeading
        eyebrow="My reading community"
        title="Batch 4 · 10-page group"
        action={
          <Button
            variant="outline"
            onClick={() => {
              setMove(true);
              setSent(false);
            }}
          >
            <ArrowRightLeft />
            Request a move
          </Button>
        }
      />
      <div className="mb-9 grid grid-cols-2 gap-6 border-y border-border py-6 sm:grid-cols-4">
        {[
          { label: 'Members', value: '58' },
          { label: 'Pace', value: '10 pages/day' },
          { label: 'Reading days', value: 'Mon – Fri' },
          { label: 'My pace admin', value: 'Amina Yusuf' },
        ].map((item) => (
          <div key={item.label}>
            <p className="text-[10px] text-muted-foreground">{item.label}</p>
            <p className="mt-2 text-sm font-semibold">{item.value}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-9 lg:grid-cols-2">
        <section>
          <SectionHeading title="Live review sessions" />
          <article className="rounded-lg border border-border bg-surface p-5">
            <span className="flex items-center gap-2 text-xs text-teal-foreground">
              <Video className="size-4" />
              Upcoming · Telegram live
            </span>
            <h3 className="mt-4 font-display text-xl font-semibold">
              The Sealed Nectar
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Patience, community, and the lessons we carry.
            </p>
            <p className="mt-5 flex items-center gap-2 text-xs">
              <CalendarDays className="size-4 text-muted-foreground" />
              Sunday, 6 December · 8:00 PM EAT
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              Hosted by Amina Yusuf · 45 minutes
            </p>
            <Button
              className="mt-5"
              variant="outline"
              onClick={() => setJoin(true)}
            >
              <Video />
              Join session
            </Button>
          </article>
          <h3 className="mb-2 mt-7 font-sans text-sm font-semibold">
            Past reviews
          </h3>
          {[
            {
              title: 'The first revelation',
              date: '29 November',
              state: 'Attended',
            },
            {
              title: 'The early community',
              date: '22 November',
              state: 'Attended',
            },
          ].map((session) => (
            <div
              key={session.title}
              className="flex justify-between gap-3 border-b border-border py-4"
            >
              <div>
                <p className="text-sm">{session.title}</p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {session.date}
                </p>
              </div>
              <span className="flex items-center gap-1 text-xs text-teal-foreground">
                <Check className="size-3" />
                {session.state}
              </span>
            </div>
          ))}
        </section>
        <section>
          <SectionHeading title="Group pulse" />
          <div className="space-y-6 border-y border-border py-6">
            <div>
              <p className="mb-3 flex justify-between text-xs">
                <span>Current book progress</span>
                <span>45%</span>
              </p>
              <progress
                aria-label="Group reading progress"
                className="reading-progress w-full"
                value={45}
                max={100}
              />
            </div>
            <div>
              <p className="mb-3 flex justify-between text-xs">
                <span>Weekly reflections submitted</span>
                <span>42 / 58</span>
              </p>
              <progress
                aria-label="Group weekly reflections"
                className="reading-progress w-full"
                value={42}
                max={58}
              />
            </div>
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Users className="size-4" />
              Group totals only · Personal reflections stay private
            </p>
          </div>
          <div className="mt-8">
            <SectionHeading title="My move requests" />
            {!requests.length ? (
              <p className="border-y border-border py-5 text-sm text-muted-foreground">
                No pending requests.
              </p>
            ) : (
              requests.map((request) => (
                <div key={request.id} className="border-y border-border py-5">
                  <p className="flex items-center justify-between gap-3 text-sm font-semibold">
                    {groups.find((item) => item.id === request.group)?.name}
                    <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                      <Clock className="size-3" />
                      Pending · Preview
                    </span>
                  </p>
                  <p className="mt-3 text-sm text-muted-foreground">
                    {request.note}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Preference: {request.preference || 'None given'}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
      <Dialog open={join} onOpenChange={setJoin}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Telegram live review</DialogTitle>
            <DialogDescription>
              Sunday, 6 December · 8:00 PM EAT
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm leading-7 text-muted-foreground">
            The Telegram session link has not been connected. Joining this
            preview does not record attendance; a verified attendance connection
            is needed.
          </p>
          <Button variant="outline" onClick={() => setJoin(false)}>
            Close
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={move} onOpenChange={setMove}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Request a group move</DialogTitle>
            <DialogDescription>
              Current group: Batch 4 · 10-page group
            </DialogDescription>
          </DialogHeader>
          {sent ? (
            <div className="py-6 text-center">
              <Check className="mx-auto mb-4 size-7 text-teal-foreground" />
              <p className="font-semibold">Request saved in this preview</p>
              <p className="mt-3 text-sm text-muted-foreground">
                Your group has not changed. No request has been sent to an
                admin.
              </p>
              <Button
                className="mt-5"
                variant="outline"
                onClick={() => setMove(false)}
              >
                Done
              </Button>
            </div>
          ) : (
            <form
              className="space-y-5"
              onSubmit={(event) => {
                event.preventDefault();
                requestMove({
                  id: crypto.randomUUID(),
                  group,
                  note: note.trim(),
                  preference: preference.trim(),
                });
                setSent(true);
                setNote('');
                setPreference('');
              }}
            >
              <div className="space-y-2">
                <Label>Preferred group</Label>
                <Select value={group} onValueChange={setGroup}>
                  <SelectTrigger aria-label="Preferred group">
                    <SelectValue placeholder="Choose a batch and pace" />
                  </SelectTrigger>
                  <SelectContent>
                    {groups
                      .filter((item) => item.id !== 'g-b4-10')
                      .map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {
                            batches.find((batch) => batch.id === item.batchId)
                              ?.name
                          }{' '}
                          · {item.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="move-preference">
                  Reading preference · optional
                </Label>
                <Input
                  id="move-preference"
                  value={preference}
                  onChange={(event) => setPreference(event.target.value)}
                  placeholder="A slower pace, a different schedule…"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="move-note">Reason for your request</Label>
                <Textarea
                  id="move-note"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Tell your admin what would work better for you…"
                  required
                />
              </div>
              <Button className="w-full" disabled={!group || !note.trim()}>
                <ArrowRightLeft />
                Save request preview
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
