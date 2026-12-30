'use client';

import { Copy, ExternalLink, Phone } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

type MemberOutreachActionsProps = {
  memberName: string;
  telegramUsername: string | null;
  phone: string | null;
};

export function MemberOutreachActions({
  memberName,
  telegramUsername,
  phone,
}: MemberOutreachActionsProps) {
  const cleanUsername = telegramUsername?.trim().replace(/^@+/, '') || null;
  const cleanPhone = phone?.trim() || null;

  async function copyToClipboard(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`Copied ${label}`);
    } catch {
      toast.error(`Could not copy ${label}`);
    }
  }

  if (!cleanUsername && !cleanPhone) {
    return (
      <span className="text-xs text-muted-foreground">No contact info</span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {cleanUsername ? (
        <>
          <Button variant="outline" size="sm" asChild>
            <a
              href={`https://t.me/${cleanUsername}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open Telegram for ${memberName}`}
            >
              <ExternalLink aria-hidden="true" className="size-4" />
              <span>Open Telegram</span>
            </a>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              copyToClipboard(`@${cleanUsername}`, `@${cleanUsername}`)
            }
            aria-label={`Copy Telegram username @${cleanUsername}`}
          >
            <Copy aria-hidden="true" className="size-4" />
            <span>Copy @{cleanUsername}</span>
          </Button>
        </>
      ) : null}

      {cleanPhone ? (
        <>
          <Button variant="outline" size="sm" asChild>
            <a href={`tel:${cleanPhone}`} aria-label={`Call ${memberName}`}>
              <Phone aria-hidden="true" className="size-4" />
              <span>Call</span>
            </a>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => copyToClipboard(cleanPhone, cleanPhone)}
            aria-label={`Copy phone number for ${memberName}`}
          >
            <Copy aria-hidden="true" className="size-4" />
            <span>Copy phone</span>
          </Button>
        </>
      ) : null}
    </div>
  );
}
