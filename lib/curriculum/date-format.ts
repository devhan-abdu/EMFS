export function formatDateKey(
  dateKey: string,
  style: 'long' | 'short' | 'weekday' = 'long',
) {
  const options: Intl.DateTimeFormatOptions =
    style === 'weekday'
      ? { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }
      : style === 'short'
        ? { day: 'numeric', month: 'short', timeZone: 'UTC' }
        : { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };
  return new Intl.DateTimeFormat('en', options).format(
    new Date(`${dateKey.slice(0, 10)}T00:00:00Z`),
  );
}
