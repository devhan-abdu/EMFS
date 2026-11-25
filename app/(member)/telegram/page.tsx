import { buildTelegramMiniAppUrl } from '@/lib/telegram/mini-app-links';
import { TgBootstrap } from '@/components/telegram/tg-bootstrap';

export default function TgEntry() {
  return (
    <TgBootstrap
      miniAppUrl={buildTelegramMiniAppUrl(process.env.TELEGRAM_MINI_APP_URL)}
    />
  );
}
