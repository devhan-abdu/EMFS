import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const databaseUrl = process.env.DATABASE_URL;

async function hasBookReflectionsV2Columns(
  sql: postgres.Sql,
): Promise<boolean> {
  try {
    const rows = await sql`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'book_reflections'
        AND column_name IN ('source', 'title')
    `;
    return rows.length === 2;
  } catch {
    return false;
  }
}

describe('book_reflections database constraints & importer compatibility', async () => {
  const sql = databaseUrl
    ? postgres(databaseUrl, { max: 1, connect_timeout: 3 })
    : null;
  const ready = sql ? await hasBookReflectionsV2Columns(sql) : false;

  const ids = {
    profileA: randomUUID(),
    profileB: randomUUID(),
    batchId: randomUUID(),
    paceGroupId: randomUUID(),
    slotId: randomUUID(),
    bookId: randomUUID(),
  };

  beforeAll(async () => {
    if (!sql || !ready) return;

    await sql`
      INSERT INTO profiles (id, role)
      VALUES (${ids.profileA}, 'member'), (${ids.profileB}, 'member')
    `;
    await sql`
      INSERT INTO catalog_slots (id, sequence_order)
      VALUES (${ids.slotId}, 999991)
    `;
    await sql`
      INSERT INTO books (id, title, catalog_slot_id)
      VALUES (${ids.bookId}, 'Integration Test Book', ${ids.slotId})
    `;
    await sql`
      INSERT INTO batches (id, name, max_members, created_by)
      VALUES (${ids.batchId}, ${`int-batch-${ids.batchId}`}, 50, ${ids.profileA})
    `;
    await sql`
      INSERT INTO pace_groups (id, batch_id, name, max_pages, active_catalog_slot_id)
      VALUES (${ids.paceGroupId}, ${ids.batchId}, '10 pages', 10, ${ids.slotId})
    `;
  });

  afterAll(async () => {
    if (!sql) return;
    if (ready) {
      await sql`DELETE FROM book_reflections WHERE batch_id = ${ids.batchId}`;
      await sql`DELETE FROM pace_groups WHERE id = ${ids.paceGroupId}`;
      await sql`DELETE FROM batches WHERE id = ${ids.batchId}`;
      await sql`DELETE FROM books WHERE id = ${ids.bookId}`;
      await sql`DELETE FROM catalog_slots WHERE id = ${ids.slotId}`;
      await sql`DELETE FROM profiles WHERE id IN (${ids.profileA}, ${ids.profileB})`;
    }
    await sql.end();
  });

  it.skipIf(!ready)(
    'defaults visibility to private and allows multiple in_app rows with NULL telegram fields',
    async () => {
      if (!sql) return;

      const inserted = await sql`
        INSERT INTO book_reflections (
          profile_id, batch_id, pace_group_id, book_id, source, title, content, posted_at
        )
        VALUES
          (${ids.profileA}, ${ids.batchId}, ${ids.paceGroupId}, ${ids.bookId}, 'in_app', 'Note 1', 'Body 1', NOW()),
          (${ids.profileA}, ${ids.batchId}, ${ids.paceGroupId}, ${ids.bookId}, 'in_app', 'Note 2', 'Body 2', NOW())
        RETURNING id, visibility::text AS visibility, attendance_number
      `;

      expect(inserted).toHaveLength(2);
      expect(inserted[0]?.visibility).toBe('private');
      expect(inserted[0]?.attendance_number).toBeNull();
    },
  );

  it.skipIf(!ready)(
    'enforces in_app title, attendance_number IS NULL, and telegram source CHECK constraints',
    async () => {
      if (!sql) return;

      await expect(
        sql`
          INSERT INTO book_reflections (
            profile_id, batch_id, pace_group_id, book_id, source, title, content, posted_at
          )
          VALUES (${ids.profileA}, ${ids.batchId}, ${ids.paceGroupId}, ${ids.bookId}, 'in_app', '   ', 'Body', NOW())
        `,
      ).rejects.toThrow();

      await expect(
        sql`
          INSERT INTO book_reflections (
            profile_id, batch_id, pace_group_id, book_id, source, title, content, visibility, attendance_number, posted_at
          )
          VALUES (${ids.profileA}, ${ids.batchId}, ${ids.paceGroupId}, ${ids.bookId}, 'in_app', 'Valid', 'Body', 'public', 1, NOW())
        `,
      ).rejects.toThrow();

      await expect(
        sql`
          INSERT INTO book_reflections (
            profile_id, batch_id, pace_group_id, book_id, source, title, content, telegram_chat_id, telegram_message_id, posted_at
          )
          VALUES (${ids.profileA}, ${ids.batchId}, ${ids.paceGroupId}, ${ids.bookId}, 'in_app', 'Valid', 'Body', 'chat-1', 100, NOW())
        `,
      ).rejects.toThrow();
    },
  );

  it.skipIf(!ready)(
    'preserves telegram_import public constraint and bare ON CONFLICT DO NOTHING deduplication',
    async () => {
      if (!sql) return;

      await expect(
        sql`
          INSERT INTO book_reflections (
            profile_id, batch_id, pace_group_id, book_id, source, visibility, content, telegram_chat_id, telegram_message_id, posted_at
          )
          VALUES (${ids.profileB}, ${ids.batchId}, ${ids.paceGroupId}, ${ids.bookId}, 'telegram_import', 'private', 'Body', 'chat-tg-1', 42, NOW())
        `,
      ).rejects.toThrow();

      const first = await sql`
        INSERT INTO book_reflections (
          profile_id, batch_id, pace_group_id, book_id, source, visibility, content, attendance_number, telegram_chat_id, telegram_message_id, posted_at
        )
        VALUES (${ids.profileB}, ${ids.batchId}, ${ids.paceGroupId}, ${ids.bookId}, 'telegram_import', 'public', 'Imported', 1, 'chat-tg-1', 42, NOW())
        ON CONFLICT DO NOTHING
        RETURNING id
      `;
      const duplicate = await sql`
        INSERT INTO book_reflections (
          profile_id, batch_id, pace_group_id, book_id, source, visibility, content, attendance_number, telegram_chat_id, telegram_message_id, posted_at
        )
        VALUES (${ids.profileB}, ${ids.batchId}, ${ids.paceGroupId}, ${ids.bookId}, 'telegram_import', 'public', 'Imported dup', 2, 'chat-tg-1', 42, NOW())
        ON CONFLICT DO NOTHING
        RETURNING id
      `;

      expect(first).toHaveLength(1);
      expect(duplicate).toHaveLength(0);
    },
  );
});
