import { describe, expect, it } from 'vitest';

import { createCurriculumImportDump } from '../curriculum-dump';

const sourceBatchId = 'be159013-6df6-4f6e-ae46-9de2abd39203';

function sourceDump(overrides: Record<string, unknown> = {}) {
  return {
    batch: { name: 'Batch 1' },
    catalog: [
      {
        order: 1,
        title: 'The Example Book',
        aliases: ['Example'],
        author: null,
        pageCount: null,
        pageCountSource: null,
      },
    ],
    curriculumSteps: [
      {
        paceGroup: 'Ten Pages',
        bookTitle: 'The Example Book',
        paceSize: 10,
        stepNumber: 1,
        startPage: 1,
        endPage: 10,
        contentHtml: 'Read pages one to ten',
        imagePath: null,
        imagePaths: [],
        messageIds: [11],
      },
    ],
    ...overrides,
  };
}

describe('createCurriculumImportDump', () => {
  it('creates a batch-independent catalog and deduplicated curriculum steps', () => {
    const dump = createCurriculumImportDump(
      [
        { name: 'batch1.json', data: sourceDump() },
        {
          name: 'batch2.json',
          data: sourceDump({
            batch: { name: 'Batch 2' },
            catalog: [
              {
                order: 1,
                title: 'The Example Book',
                aliases: ['Example Book'],
                author: null,
                pageCount: null,
                pageCountSource: null,
              },
            ],
            curriculumSteps: [
              {
                paceGroup: 'Twenty Pages',
                bookTitle: 'The Example Book',
                paceSize: 10,
                stepNumber: 1,
                startPage: 1,
                endPage: 10,
                contentHtml: 'Different group caption',
                imagePaths: ['image.jpg'],
                messageIds: [12],
              },
            ],
          }),
        },
      ],
      sourceBatchId,
    );

    expect(dump).not.toHaveProperty('batch');
    expect(dump.catalog[0].aliases).toEqual(['Example', 'Example Book']);
    expect(dump.curriculumSteps).toHaveLength(1);
    expect(dump.curriculumSteps[0]).toMatchObject({
      bookTitle: 'The Example Book',
      sourceBatchId,
      messageIds: [11, 12],
      imagePaths: ['image.jpg'],
      sourcePaceGroups: ['Ten Pages', 'Twenty Pages'],
    });
    expect(dump.warnings).toContainEqual(
      expect.objectContaining({ code: 'DUPLICATE_STEP_CONTENT_CONFLICT' }),
    );
  });

  it('keeps distinct ranges as versions and flags source catalog conflicts', () => {
    const dump = createCurriculumImportDump(
      [
        {
          name: 'batch1.json',
          data: sourceDump({
            catalog: [
              {
                order: 1,
                title: 'The Example Book',
                aliases: ['Example'],
                author: null,
                pageCount: 240,
                pageCountSource: 'config',
              },
            ],
          }),
        },
        {
          name: 'batch2.json',
          data: sourceDump({
            catalog: [
              {
                order: 1,
                title: 'The Example Book',
                aliases: [],
                author: null,
                pageCount: 250,
                pageCountSource: 'config',
              },
            ],
            curriculumSteps: [
              {
                paceGroup: 'Ten Pages',
                bookTitle: 'The Example Book',
                paceSize: 10,
                stepNumber: 1,
                startPage: 11,
                endPage: 20,
                contentHtml: 'Read pages eleven to twenty',
                imagePaths: [],
                messageIds: [13],
              },
            ],
          }),
        },
      ],
      sourceBatchId,
    );

    expect(dump.catalog[0].pageCount).toBeNull();
    expect(dump.curriculumSteps.map((step) => step.version)).toEqual([1, 2]);
    expect(dump.warnings).toContainEqual(
      expect.objectContaining({ code: 'BOOK_PAGE_COUNT_CONFLICT' }),
    );
  });

  it('rejects catalog order collisions and invalid source batch IDs', () => {
    expect(() =>
      createCurriculumImportDump(
        [
          { name: 'first.json', data: sourceDump() },
          {
            name: 'collision.json',
            data: sourceDump({
              catalog: [{ order: 1, title: 'A different book', aliases: [] }],
            }),
          },
        ],
        sourceBatchId,
      ),
    ).toThrow(/Catalog order 1 conflicts/);
    expect(() => createCurriculumImportDump([], 'not-a-uuid')).toThrow(
      /must be a UUID/,
    );
  });
});
