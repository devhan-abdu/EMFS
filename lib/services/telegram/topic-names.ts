export function paceTopicName(group: {
  name: string;
  minPages: number;
  maxPages: number;
}): string {
  const pace =
    group.minPages === group.maxPages
      ? `${group.maxPages} pages`
      : `${group.minPages}–${group.maxPages} pages`;
  return `${group.name.trim().replace(/\s+/g, ' ')} · ${pace}`;
}

/** Case-, spacing- and Unicode-insensitive form used only for comparison. */
export function normalizeName(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}
