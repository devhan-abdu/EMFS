import { describe, expect, it } from 'vitest';

import { sanitizeTelegramHtml } from '../lib/curriculum/sanitize-telegram-html';

describe('sanitizeTelegramHtml', () => {
  it('keeps supported Telegram formatting and an absolute HTTP(S) link', () => {
    const result = sanitizeTelegramHtml(
      '<b>bold</b><i>italic</i><u>underlined</u><s>struck</s><code>x</code><pre>y</pre><blockquote>quote</blockquote><tg-spoiler>hidden</tg-spoiler><a href="https://example.com/path">link</a>',
    );

    expect(result).toBe(
      '<b>bold</b><i>italic</i><u>underlined</u><s>struck</s><code>x</code><pre>y</pre><blockquote>quote</blockquote><tg-spoiler>hidden</tg-spoiler><a href="https://example.com/path">link</a>',
    );
  });

  it('removes unsupported markup, unsafe attributes, and non-HTTP(S) links', () => {
    const result = sanitizeTelegramHtml(
      '<script>alert(1)</script><b onclick="alert(1)">bold</b><a href="javascript:alert(1)" target="_blank">bad</a><a href="/relative">relative</a>',
    );

    expect(result).toBe('<b>bold</b><a>bad</a><a>relative</a>');
  });
});
