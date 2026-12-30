const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const START_PARAM = /^[A-Za-z0-9_-]{1,512}$/;
const TELEGRAM_LINK_HOSTS = new Set(['t.me', 'telegram.me']);

export function getReflectionReminderIdFromStartParam(
  startParam?: string | null,
): string | null {
  const match = startParam?.match(/^reflections_(.+)$/);
  if (!match || !UUID.test(match[1])) return null;

  return match[1];
}

export function getApplicationPathFromStartParam(
  startParam?: string | null,
): string | null {
  if (startParam === 'reflections') {
    return '/me/reflections';
  }
  const reminderId = getReflectionReminderIdFromStartParam(startParam);
  if (reminderId) {
    return `/me/reflections?reminderId=${reminderId}`;
  }
  const batchId = getApplicationBatchIdFromStartParam(startParam);
  return batchId ? `/telegram/batches/${batchId}/apply` : null;
}

export function getApplicationBatchIdFromStartParam(
  startParam?: string | null,
): string | null {
  const match = startParam?.match(/^apply_(.+)$/);
  if (!match || !UUID.test(match[1])) return null;

  return match[1];
}

export function buildTelegramMiniAppUrl(
  configuredUrl?: string,
  startParam?: string,
): string | null {
  if (!configuredUrl) return null;

  let url: URL;
  try {
    url = new URL(configuredUrl);
  } catch {
    return null;
  }

  if (
    url.protocol !== 'https:' ||
    !TELEGRAM_LINK_HOSTS.has(url.hostname.toLowerCase())
  ) {
    return null;
  }

  if (startParam !== undefined) {
    if (!START_PARAM.test(startParam)) return null;
    url.searchParams.set('startapp', startParam);
  }

  return url.toString();
}
