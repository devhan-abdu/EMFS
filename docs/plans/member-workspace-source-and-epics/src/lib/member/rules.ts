export type ReflectionVisibility = 'private' | 'public';
export interface MemberReflection {
  id: string;
  bookId: string;
  title: string;
  text: string;
  date: string;
  week: string | null;
  visibility: ReflectionVisibility;
  scheduledFor: string | null;
}
export function canScheduleReflection(visibility: ReflectionVisibility) {
  return visibility === 'public';
}
export function reflectionAttendance(
  reflections: MemberReflection[],
  week: string,
) {
  return reflections.some((reflection) => reflection.week === week);
}
export function examScore(
  answers: Record<string, number>,
  questions: { id: string; correctIndex: number }[],
) {
  const correct = questions.filter(
    (question) => answers[question.id] === question.correctIndex,
  ).length;
  return {
    correct,
    total: questions.length,
    percent: questions.length
      ? Math.round((correct / questions.length) * 100)
      : 0,
  };
}
