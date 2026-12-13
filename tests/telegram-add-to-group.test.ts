import { describe, expect, it } from 'vitest';

import { buildAddToGroupLink } from '@/lib/telegram/add-to-group';

describe('buildAddToGroupLink', () => {
  it('includes startgroup payload and required admin rights', () => {
    const url = buildAddToGroupLink('emfs_test_bot', 'ABCD2345');
    expect(url).toBe(
      'https://t.me/emfs_test_bot?startgroup=ABCD2345&admin=manage_chat+delete_messages+promote_members+invite_users+pin_messages+manage_topics',
    );
  });

  it('rejects invalid payloads', () => {
    expect(() => buildAddToGroupLink('emfs_test_bot', 'bad payload!')).toThrow(
      'Invalid payload',
    );
  });
});
