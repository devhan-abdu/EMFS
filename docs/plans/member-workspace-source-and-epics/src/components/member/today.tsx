import { Link } from '@tanstack/react-router';
import { Check, ArrowLeft, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMember } from '@/lib/member/store';
import { MemberHeading } from './shared';
import { ReflectionEditor } from './reflection-editor';
export function MemberToday() {
  const { readToday, markRead } = useMember();
  return (
    <>
      <Button
        asChild
        variant="link"
        className="mb-5 h-auto p-0 text-xs text-muted-foreground"
      >
        <Link to="/member-workspace">
          <ArrowLeft />
          Overview
        </Link>
      </Button>
      <MemberHeading
        eyebrow="Latest reading · Friday, 4 December"
        title="Today's reading"
        action={
          <span className="text-xs text-muted-foreground">
            Step 15 · 10-page group
          </span>
        }
      />
      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <article className="border-y border-border py-7">
          <p className="text-xs font-medium text-teal-foreground">
            The Sealed Nectar
          </p>
          <h2 className="mt-3 font-display text-2xl font-semibold">
            Steadfastness and mutual support
          </h2>
          <div className="my-6 flex flex-wrap gap-6 border-y border-border py-4 text-sm">
            <div>
              <span className="block text-[10px] text-muted-foreground">
                English edition
              </span>
              <span className="mt-1 block font-semibold">Pages 141–150</span>
            </div>
            <div>
              <span className="block text-[10px] text-muted-foreground">
                Amharic edition
              </span>
              <span className="mt-1 block font-semibold">Pages 169–180</span>
            </div>
          </div>
          <div className="space-y-5 text-sm leading-8">
            <p>Assalamu alaikum, readers.</p>
            <p>
              Today, read the passage on the boycott and the community's
              response to hardship. Notice how patience and mutual care helped
              people remain steadfast.
            </p>
            <h3 className="font-sans font-semibold">As you read</h3>
            <ul className="list-disc space-y-2 pl-5">
              <li>Which act of support stood out to you?</li>
              <li>
                What can you practise when someone around you is facing
                difficulty?
              </li>
              <li>Keep one lesson for your weekly reflection.</li>
            </ul>
            <p className="border-l-2 border-teal pl-4 font-display text-lg">
              Small, consistent steps make a meaningful journey.
            </p>
          </div>
          <p className="mt-8 text-xs text-muted-foreground">
            Posted by Amina Yusuf · Your pace admin
          </p>
        </article>
        <aside>
          <h2 className="font-display text-xl font-semibold">
            Your reading check-in
          </h2>
          <div className="mt-5 border-y border-border py-6">
            <p className="text-sm">
              {readToday
                ? "Today's reading is complete."
                : 'Ready when you are.'}
            </p>
            <Button
              className="mt-5 w-full"
              disabled={readToday}
              onClick={markRead}
            >
              {readToday ? <Check /> : <BookOpen />}
              {readToday ? 'Marked as read' : 'Mark as read'}
            </Button>
            <p className="mt-3 text-xs leading-6 text-muted-foreground">
              Reading builds your streak. Your weekly reflection records
              attendance.
            </p>
          </div>
          <div className="mt-7">
            <h3 className="mb-4 font-display text-lg">
              Save a personal reflection
            </h3>
            <ReflectionEditor />
          </div>
        </aside>
      </div>
    </>
  );
}
