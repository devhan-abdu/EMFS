import { PRODUCT_TIMEZONE } from './constants';

export function localMidnightAsUtc(
  dateKey: string,
  timeZone = PRODUCT_TIMEZONE,
): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new Error('Scheduled date must use YYYY-MM-DD format.');
  }
  const [year, month, day] = dateKey.split('-').map(Number);
  const localMidnight = Date.UTC(year, month - 1, day);
  const normalizedDate = new Date(localMidnight).toISOString().slice(0, 10);
  if (normalizedDate !== dateKey) {
    throw new Error('Scheduled date must be a valid YYYY-MM-DD date.');
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = Object.fromEntries(
    formatter
      .formatToParts(new Date(localMidnight))
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]),
  );
  const representedAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  const instant = new Date(localMidnight - (representedAsUtc - localMidnight));
  const check = Object.fromEntries(
    formatter
      .formatToParts(instant)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value]),
  );

  if (
    check.year !== String(year) ||
    check.month !== String(month).padStart(2, '0') ||
    check.day !== String(day).padStart(2, '0') ||
    check.hour !== '00' ||
    check.minute !== '00'
  ) {
    throw new Error(`Local midnight does not exist in timezone ${timeZone}.`);
  }

  return instant;
}
