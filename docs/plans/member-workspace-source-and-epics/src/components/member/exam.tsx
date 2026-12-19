import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, Trophy, Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAdminStore } from '@/lib/curriculum/admin-store';
import { useMember, memberBooks } from '@/lib/member/store';
import { memberQuestions } from '@/lib/member/questions';
import { examScore } from '@/lib/member/rules';
import { MemberHeading } from './shared';
export function MemberExam({ bookId }: { bookId: string }) {
  const { books } = useAdminStore();
  const { examResults, setExamResult } = useMember();
  const book = books.find((item) => item.id === bookId);
  const record = memberBooks.find((item) => item.bookId === bookId);
  const questions = memberQuestions[bookId] ?? [];
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const result = examResults[bookId];
  if (!book || record?.status !== 'completed')
    return (
      <MemberHeading
        eyebrow="Book exam"
        title="Finish this book to unlock its exam"
      />
    );
  const complete =
    questions.length > 0 &&
    questions.every((question) => answers[question.id] !== undefined);
  return (
    <>
      <Button
        asChild
        variant="link"
        className="mb-5 h-auto p-0 text-xs text-muted-foreground"
      >
        <Link to="/member-workspace/books/$bookId" params={{ bookId }}>
          <ArrowLeft />
          Back to book
        </Link>
      </Button>
      <MemberHeading
        eyebrow="End-of-book check · Sample questions"
        title={book.title}
      />
      {result !== undefined ? (
        <>
          <section className="mb-8 border-y border-border py-9 text-center">
            <Trophy className="mx-auto size-8 text-gold-foreground" />
            <h2 className="mt-5 font-display text-5xl font-semibold">
              {result}
              <span className="text-xl text-muted-foreground"> / 100</span>
            </h2>
            <p className="mt-3 text-sm">Your final exam result</p>
            <p className="mt-2 text-xs text-muted-foreground">
              Your overall book mark uses the weighting set by your admin.
            </p>
            <Button asChild variant="outline" className="mt-6">
              <Link to="/member-workspace/books/$bookId" params={{ bookId }}>
                View book marks
              </Link>
            </Button>
          </section>
          {submitted &&
            questions.map((question) => (
              <div key={question.id} className="border-b border-border py-5">
                <h3 className="flex items-start gap-2 font-sans text-sm font-semibold">
                  {answers[question.id] === question.correctIndex ? (
                    <Check className="size-4 shrink-0 text-teal-foreground" />
                  ) : (
                    <X className="size-4 shrink-0 text-destructive" />
                  )}
                  {question.prompt}
                </h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  Correct answer: {question.options[question.correctIndex]}
                </p>
                <p className="mt-2 text-xs leading-6 text-muted-foreground">
                  {question.explanation}
                </p>
              </div>
            ))}
        </>
      ) : (
        <form
          className="max-w-2xl"
          onSubmit={(event) => {
            event.preventDefault();
            if (!complete) return;
            setExamResult(bookId, examScore(answers, questions).percent);
            setSubmitted(true);
          }}
        >
          <div className="mb-4 flex justify-between border-y border-border py-4 text-xs text-muted-foreground">
            <span>{questions.length} questions · Automatically marked</span>
            <span>
              {Object.keys(answers).length}/{questions.length} answered
            </span>
          </div>
          {questions.map((question, index) => (
            <fieldset key={question.id} className="border-b border-border py-6">
              <legend className="float-left mb-4 w-full text-sm font-semibold">
                {index + 1}. {question.prompt}
              </legend>
              <div className="clear-both space-y-2">
                {question.options.map((option, optionIndex) => (
                  <label
                    key={option}
                    className={`flex cursor-pointer items-center gap-3 rounded-md border px-4 py-3 text-sm ${answers[question.id] === optionIndex ? 'border-teal bg-accent' : 'border-border'}`}
                  >
                    <input
                      type="radio"
                      name={question.id}
                      checked={answers[question.id] === optionIndex}
                      onChange={() =>
                        setAnswers((items) => ({
                          ...items,
                          [question.id]: optionIndex,
                        }))
                      }
                    />
                    {option}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <Button type="submit" className="mt-6" disabled={!complete}>
            <Check />
            Submit exam
          </Button>
        </form>
      )}
    </>
  );
}
