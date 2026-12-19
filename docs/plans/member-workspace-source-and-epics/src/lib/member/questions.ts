export interface MemberQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}
export const memberQuestions: Record<string, MemberQuestion[]> = {
  'book-purification': [
    {
      id: 'p1',
      prompt: 'Which practice helps counter envy?',
      options: [
        'Comparing ourselves more often',
        'Practising gratitude',
        'Seeking praise',
        'Ignoring others',
      ],
      correctIndex: 1,
      explanation:
        'Gratitude redirects attention toward the blessings we already have.',
    },
    {
      id: 'p2',
      prompt:
        'What is a constructive response to noticing a fault in the heart?',
      options: [
        'Honest reflection and steady practice',
        'Pretending it is not there',
        'Blaming someone else',
        'Giving up',
      ],
      correctIndex: 0,
      explanation:
        'Honest self-reflection is the beginning of meaningful change.',
    },
    {
      id: 'p3',
      prompt: 'Which choice is closest to humility?',
      options: [
        'Seeking recognition',
        'Feeling superior',
        'Accepting correction',
        'Dismissing advice',
      ],
      correctIndex: 2,
      explanation: 'Humility makes room for learning and correction.',
    },
  ],
  'book-quran-companion': [
    {
      id: 'q1',
      prompt: 'What supports thoughtful reading?',
      options: [
        'Speed alone',
        'Attention to meaning',
        'Counting pages only',
        'Avoiding questions',
      ],
      correctIndex: 1,
      explanation:
        'Attention to meaning supports reflection and understanding.',
    },
    {
      id: 'q2',
      prompt: 'What can we bring from reading into daily life?',
      options: [
        'Nothing',
        'Only a page total',
        'A lesson to practise',
        'Only a title',
      ],
      correctIndex: 2,
      explanation: 'Reflection connects reading to our choices and actions.',
    },
    {
      id: 'q3',
      prompt: 'What helps us revisit a lesson?',
      options: [
        'Keeping a reflection journal',
        'Never reviewing',
        'Rushing ahead',
        'Reading without attention',
      ],
      correctIndex: 0,
      explanation: 'A journal preserves thoughts we can return to.',
    },
  ],
};
