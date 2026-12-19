import type { ImportBookConfig } from './config';

const FANCY_TO_ASCII: Record<string, string> = {
  '∂': 'd',
  α: 'a',
  у: 'y',
  в: 'b',
  σ: 'o',
  к: 'k',
  ρ: 'p',
  є: 'e',
  я: 'r',
  ѕ: 's',
};

/** Replaces the lookalike letters used by Telegram's decorative keyboards. */
export function cleanTelegramText(rawText: string): string {
  return rawText
    .normalize('NFKC')
    .replace(
      /[∂αувσкρєяѕ]/gu,
      (character) => FANCY_TO_ASCII[character] ?? character,
    )
    .toLowerCase();
}

/** Lowercase, strip punctuation, collapse spaces. Keeps letters of any script. */
export function normalizeForMatch(input: string): string {
  return cleanTelegramText(input)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export type BookMatch =
  | { kind: 'matched'; book: ImportBookConfig }
  | { kind: 'ambiguous'; candidates: ImportBookConfig[] }
  | { kind: 'none' };

/**
 * Finds which configured book a caption talks about, by title or alias.
 * Never guesses: if the caption names two different books, the result is
 * ambiguous.
 */
export function matchBook(
  caption: string,
  books: ImportBookConfig[],
): BookMatch {
  const haystack = ` ${normalizeForMatch(caption)} `;
  const found: { book: ImportBookConfig; needle: string }[] = [];

  for (const book of books) {
    let best = '';
    for (const name of [book.title, ...book.aliases]) {
      const needle = normalizeForMatch(name);
      if (
        needle &&
        haystack.includes(` ${needle} `) &&
        needle.length > best.length
      ) {
        best = needle;
      }
    }
    if (best) found.push({ book, needle: best });
  }

  // A name that is only a piece of another book's matched name does not count
  // ("think" inside "think and grow rich").
  const distinct = found.filter(
    (a) =>
      !found.some(
        (b) =>
          b.book !== a.book &&
          b.needle.length > a.needle.length &&
          ` ${b.needle} `.includes(` ${a.needle} `),
      ),
  );

  if (distinct.length === 0) return { kind: 'none' };
  if (distinct.length === 1) return { kind: 'matched', book: distinct[0].book };
  return { kind: 'ambiguous', candidates: distinct.map((d) => d.book) };
}

export type ParsedRange = { startPage: number; endPage: number };
export type ParsedPageRange = ParsedRange & {
  language: 'english' | 'amharic' | null;
};

export function parseTaskDayNumber(caption: string): number | null {
  const normalized = cleanTelegramText(caption);
  const match =
    /(?:\bday\s*[-=:]?\s*|(?:^|\s)#\s*|ቀን\s*[:=]?\s*)(\d{1,4})/iu.exec(
      normalized,
    );
  if (!match) return null;
  const day = Number(match[1]);
  return day > 0 ? day : null;
}

const DASH = '(?:-|\u2013|\u2014|_|to|\u12A5\u1235\u12A8)'; // - – — _ to እስከ
const NOT_PART_OF_WORD = '(?<![\\p{L}\\p{N}])';
const KEYWORD_RANGES = new RegExp(
  `${NOT_PART_OF_WORD}(?:pages?(?:\\s*number)?|pgs?|p|\u1308\u133D|\u1308\u1205)\\.?\\s*[=:]?\\s*(\\d{1,4})\\s*${DASH}\\s*(\\d{1,4})`,
  'giu',
);
const BARE_RANGES =
  /(?<![\d-])(\d{1,4})\s*[-\u2013\u2014_]\s*(\d{1,4})(?![\d-])/gu;

/** Finds each page range and honors language labels on the same line. */
export function parsePageRanges(caption: string): ParsedPageRange[] {
  const text = cleanTelegramText(caption);
  const ranges: Array<ParsedPageRange & { index: number; endIndex: number }> =
    [];

  for (const expression of [KEYWORD_RANGES, BARE_RANGES]) {
    expression.lastIndex = 0;
    for (const match of text.matchAll(expression)) {
      const startPage = Number(match[1]);
      const endPage = Number(match[2]);
      const index = match.index ?? 0;
      const endIndex = index + match[0].length;
      if (
        ranges.some((range) => index < range.endIndex && endIndex > range.index)
      ) {
        continue;
      }

      const lineStart = text.lastIndexOf('\n', index) + 1;
      const lineEnd = text.indexOf('\n', endIndex);
      const line = text.slice(
        lineStart,
        lineEnd === -1 ? text.length : lineEnd,
      );
      const hasEnglish = /\benglish\b|\beng\b/u.test(line);
      const hasAmharic = /\b(?:amharic|amh)\b|አማርኛ/u.test(line);
      ranges.push({
        startPage,
        endPage,
        language:
          hasEnglish !== hasAmharic
            ? hasEnglish
              ? 'english'
              : 'amharic'
            : null,
        index,
        endIndex,
      });
    }
  }

  return ranges
    .sort((a, b) => a.index - b.index)
    .map(({ startPage, endPage, language }) => ({
      startPage,
      endPage,
      language,
    }));
}

export function findInvalidPageRange(caption: string): ParsedRange | null {
  for (const { startPage, endPage } of parsePageRanges(caption)) {
    if (startPage > endPage) return { startPage, endPage };
  }
  return null;
}

/**
 * Pulls "pages 21-30", "Page number = 21 to 30" style ranges out of a caption.
 * Tries a keyword form first (page, page number, p., ገጽ), then a bare
 * "21-30". Returns null when nothing sensible is found, so the caller can
 * flag the task instead of guessing.
 */
export function parsePageRange(caption: string): ParsedRange | null {
  const range = parsePageRanges(caption).find(
    ({ startPage, endPage }) => startPage >= 1 && endPage >= startPage,
  );
  return range ? { startPage: range.startPage, endPage: range.endPage } : null;
}

/** The text after "Book =" or "Book:" on its line, if the post has one. */
export function extractLabeledBook(caption: string): string | null {
  const m = /(?<![\p{L}\p{N}])book\s*[=:]\s*([^\n]+)/iu.exec(
    cleanTelegramText(caption),
  );
  return m ? m[1].trim() : null;
}

export function extractLabeledAuthor(caption: string): string | null {
  const m = /(?:^|\n)\s*author\s*[=:]\s*([^\r\n]+)/iu.exec(
    caption.normalize('NFKC'),
  );
  return m?.[1].trim() || null;
}

/**
 * Finds the book of a task post. The "Book = ..." line is trusted first; if
 * it names no configured book, the whole text is searched.
 */
export function matchBookInCaption(
  caption: string,
  books: ImportBookConfig[],
): BookMatch {
  const labeled = extractLabeledBook(caption);
  if (labeled) {
    const match = matchBook(labeled, books);
    if (match.kind !== 'none') return match;
  }
  return matchBook(caption, books);
}

/**
 * Assigns up to two page ranges to English and Amharic. Explicit labels win;
 * otherwise the first range is English and the second is Amharic.
 */
export function parseBilingualPageRanges(caption: string): {
  english: ParsedRange | null;
  amharic: ParsedRange | null;
  extras: number;
  duplicateLanguage: boolean;
  reversedRanges: number;
} {
  const ranges = parsePageRanges(caption);
  let english: ParsedRange | null = null;
  let amharic: ParsedRange | null = null;
  const unlabeled: ParsedRange[] = [];
  let duplicateLanguage = false;
  let reversedRanges = 0;

  const normalizeRange = (range: ParsedRange): ParsedRange => {
    if (range.startPage <= range.endPage) return range;
    reversedRanges += 1;
    return { startPage: range.endPage, endPage: range.startPage };
  };
  const mergeRanges = (
    current: ParsedRange | null,
    next: ParsedRange,
  ): ParsedRange => {
    if (!current) return next;
    duplicateLanguage = true;
    return {
      startPage: Math.min(current.startPage, next.startPage),
      endPage: Math.max(current.endPage, next.endPage),
    };
  };

  for (const range of ranges) {
    const normalized = normalizeRange(range);
    const target =
      range.language === 'english'
        ? 'english'
        : range.language === 'amharic'
          ? 'amharic'
          : null;
    if (!target) {
      unlabeled.push(normalized);
    } else if (target === 'english') {
      english = mergeRanges(english, normalized);
    } else {
      amharic = mergeRanges(amharic, normalized);
    }
  }

  for (const range of unlabeled) {
    if (!english) english = range;
    else if (!amharic) amharic = range;
  }

  return {
    english,
    amharic,
    extras: Math.max(0, ranges.length - 2),
    duplicateLanguage,
    reversedRanges,
  };
}
