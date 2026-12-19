import sanitizeHtml from 'sanitize-html';

const TELEGRAM_TAGS = [
  'b',
  'i',
  'u',
  's',
  'code',
  'pre',
  'a',
  'blockquote',
  'tg-spoiler',
];

export function sanitizeTelegramHtml(content: string): string {
  return sanitizeHtml(content, {
    allowedTags: TELEGRAM_TAGS,
    allowedAttributes: { a: ['href'] },
    allowedSchemes: ['http', 'https'],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attributes): sanitizeHtml.Tag => {
        const href = attributes.href;
        if (!href) return { tagName, attribs: {} };

        try {
          const protocol = new URL(href).protocol;
          if (protocol !== 'http:' && protocol !== 'https:') {
            return { tagName, attribs: {} };
          }
        } catch {
          return { tagName, attribs: {} };
        }

        return { tagName, attribs: { href } };
      },
    },
  });
}
