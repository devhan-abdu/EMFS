import type { JSONContent } from '@tiptap/core';

/**
 * Telegram (Bot API, parse_mode "HTML") <-> Tiptap conversion.
 * Stored format in the db = Telegram HTML, with "\n" for line breaks.
 */

const MARK_TAGS: Record<string, [string, string]> = {
  bold: ['<b>', '</b>'],
  italic: ['<i>', '</i>'],
  underline: ['<u>', '</u>'],
  strike: ['<s>', '</s>'],
  code: ['<code>', '</code>'],
  spoiler: ['<tg-spoiler>', '</tg-spoiler>'],
};

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function inline(node: JSONContent): string {
  if (node.type === 'hardBreak') return '\n';
  let out = esc(node.text ?? '');
  for (const mark of node.marks ?? []) {
    if (mark.type === 'link') {
      const href = esc(String(mark.attrs?.href ?? '')).replace(/"/g, '&quot;');
      out = `<a href="${href}">${out}</a>`;
    } else if (MARK_TAGS[mark.type]) {
      const [open, close] = MARK_TAGS[mark.type];
      out = open + out + close;
    }
  }
  return out;
}

function block(node: JSONContent): string {
  if (node.type === 'blockquote') {
    return `<blockquote>${(node.content ?? []).map(block).join('\n')}</blockquote>`;
  }
  return (node.content ?? []).map(inline).join('');
}

/** Editor JSON -> Telegram HTML (no <p>, no <br>; lines joined with \n). */
export function toTelegramHtml(doc: JSONContent): string {
  return (doc.content ?? []).map(block).join('\n').replace(/\s+$/, '');
}

const toParagraphs = (s: string) =>
  s
    .split('\n')
    .map((line) => `<p>${line}</p>`)
    .join('');

/** Telegram HTML (stored) -> HTML that Tiptap can parse. */
export function fromTelegramHtml(html: string): string {
  if (!html) return '<p></p>';
  return html
    .split(/(<blockquote[^>]*>[\s\S]*?<\/blockquote>)/)
    .map((part) => {
      if (part === '' || part === '\n') return '';
      if (part.startsWith('<blockquote')) {
        return part.replace(
          /^(<blockquote[^>]*>)([\s\S]*)(<\/blockquote>)$/,
          (_m, open: string, inner: string, close: string) =>
            open + toParagraphs(inner) + close,
        );
      }
      return toParagraphs(part.replace(/^\n/, '').replace(/\n$/, ''));
    })
    .join('');
}
