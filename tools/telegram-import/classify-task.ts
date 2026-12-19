import { cleanTelegramText } from './parse-caption';

export type TaskClassification = {
  isTask: boolean;
  category: 'reading_task' | 'possible_reading_task' | 'not_a_task';
  confidence: 'high' | 'medium' | 'low';
  score: number;
  reasons: string[];
};

export const DEFAULT_TASK_SCORE = 7;

export function normalizeMessage(text: string): string {
  return cleanTelegramText(text)
    .replace(/[‘’]/g, "'")
    .replace(/\u00a0/g, ' ')
    .replace(/\u200b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const RANGE =
  /(?:pages?|pgs?|p\.?|page\s*(?:number)?|ገፅ|ገጽ|ገህ)[^0-9]*(\d{1,4})\s*(?:-|–|—|_|to|እስከ)\s*(\d{1,4})|(?<![\d-])(\d{1,4})\s*(?:-|–|—|_)\s*(\d{1,4})(?![\d-])/i;
const DAY = /(?:day\s*[=:]?\s*\d+|ቀን\s*\d+|#\d+)/i;
const CHAPTER =
  /(?:chapter\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)|ክፍል|preface)/i;
const BOOK_LABEL = /\b(?:book|የመጽሐፉ ስም)\s*[=:]/i;
const REVISION = /(?:revision|revise|revis|review|ተደግ)/i;
const ATTENDANCE = /\battendance\b/i;

export function classifyReadingTask(
  text: string,
  minScore: number = DEFAULT_TASK_SCORE,
): TaskClassification {
  const normalized = normalizeMessage(text);
  if (/\btoday'?s inspiration text\b/u.test(normalized)) {
    return {
      isTask: false,
      category: 'not_a_task',
      confidence: 'high',
      score: 0,
      reasons: ['inspiration quote, not a curriculum assignment'],
    };
  }
  if (ATTENDANCE.test(normalized)) {
    return {
      isTask: false,
      category: 'not_a_task',
      confidence: 'high',
      score: 0,
      reasons: ['attendance report, not a curriculum assignment'],
    };
  }
  if (!normalized) {
    return {
      isTask: false,
      category: 'not_a_task',
      confidence: 'high',
      score: 0,
      reasons: ['empty message'],
    };
  }

  const reasons: string[] = [];
  let score = 0;
  const range = RANGE.test(normalized);
  if (range) {
    score += 4;
    reasons.push('explicit page range');
  }
  const day = DAY.test(normalized);
  if (day) {
    score += 3;
    reasons.push('day or sequence number');
  }
  const chapter = CHAPTER.test(normalized);
  if (chapter) {
    score += 2;
    reasons.push('chapter or preface');
  }
  const bookLabel = BOOK_LABEL.test(normalized);
  if (bookLabel) {
    score += 3;
    reasons.push('book label');
  }
  const revision = REVISION.test(normalized);
  if (revision) reasons.push('revision or review wording');

  if (range && (day || chapter || bookLabel)) {
    const confirmed = !revision && score >= minScore;
    return {
      isTask: confirmed,
      category: confirmed ? 'reading_task' : 'possible_reading_task',
      confidence: confirmed ? 'high' : 'medium',
      score,
      reasons:
        score < minScore
          ? [...reasons, 'below the configured confidence threshold']
          : reasons,
    };
  }
  if (day && (chapter || bookLabel)) {
    return {
      isTask: false,
      category: 'possible_reading_task',
      confidence: 'medium',
      score,
      reasons: [...reasons, 'missing explicit page range'],
    };
  }
  if (range) {
    return {
      isTask: score >= minScore,
      category: 'possible_reading_task',
      confidence: 'medium',
      score,
      reasons: [...reasons, 'page range without enough assignment context'],
    };
  }
  if (revision || score > 0) {
    return {
      isTask: false,
      category: 'possible_reading_task',
      confidence: 'low',
      score,
      reasons: [...reasons, 'uncertain assignment context'],
    };
  }
  return {
    isTask: false,
    category: 'not_a_task',
    confidence: 'high',
    score: 0,
    reasons: ['no day, sequence, page range, chapter, or book label'],
  };
}
