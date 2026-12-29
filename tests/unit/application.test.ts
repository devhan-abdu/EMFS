import { describe, it, expect, vi, beforeEach } from 'vitest';

import { createApplication } from '@/lib/services/application/application';

import {
  createApplicationSchema,
  paceGroupPreferenceSchema,
} from '@/lib/validations/application';

import { applications } from '@/db/schema/applications';
import { getTableConfig } from 'drizzle-orm/pg-core';

import {
  createBatchMembership,
  activateApproved,
} from '@/lib/services/membership';

import { addToWaitlist } from '@/lib/services/application/waitlist';

import { db } from '@/db';

vi.mock('@/lib/services/membership', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/lib/services/membership')>();

  return {
    ...actual,
    createBatchMembership: vi.fn(),
    activateApproved: vi.fn(),
  };
});

vi.mock('@/lib/services/pace-groups/placement', () => ({
  assignMemberToPaceGroup: vi.fn(),
}));

vi.mock('@/lib/services/application/waitlist', () => ({
  addToWaitlist: vi.fn(),
}));

const dbTx = {
  query: {
    profiles: {
      findFirst: vi.fn(),
    },
    paceGroups: {
      findFirst: vi.fn(),
    },
    batchMemberships: {
      findFirst: vi.fn(),
    },
  },

  select: vi.fn(),

  insert: vi.fn(),

  update: vi.fn(),
};

vi.mock('@/db', () => ({
  db: {
    transaction: vi.fn((cb) => cb(dbTx)),

    query: {
      batchMemberships: {
        findFirst: vi.fn(),
      },
    },

    insert: vi.fn(),
  },
}));

describe('Application Validation Schema', () => {
  const validPayload = {
    firstName: 'John',
    fatherName: 'Doe',
    email: 'john@example.com',
    telegramUsername: 'johndoe',
    phoneNumber: '+251911234567',
    batchId: '123e4567-e89b-12d3-a456-426614174000',
    paceGroup: '10' as const,
  };

  it('validates correct application input', () => {
    const parsed = createApplicationSchema.safeParse(validPayload);

    expect(parsed.success).toBe(true);
  });

  it('accepts Telegram username without @ symbol', () => {
    const parsed = createApplicationSchema.safeParse({
      ...validPayload,
      telegramUsername: 'user_without_at',
    });

    expect(parsed.success).toBe(true);
  });

  it('accepts optional grandfather name', () => {
    const parsed = createApplicationSchema.safeParse({
      ...validPayload,
      grandfatherName: 'Robert',
    });

    expect(parsed.success).toBe(true);
  });

  it('rejects invalid pace_group values', () => {
    const parsed = paceGroupPreferenceSchema.safeParse('15');

    expect(parsed.success).toBe(false);
  });

  it('validates exact allowed pace_group values', () => {
    expect(paceGroupPreferenceSchema.safeParse('5').success).toBe(true);

    expect(paceGroupPreferenceSchema.safeParse('10').success).toBe(true);

    expect(paceGroupPreferenceSchema.safeParse('20').success).toBe(true);

    expect(paceGroupPreferenceSchema.safeParse('40').success).toBe(true);

    expect(paceGroupPreferenceSchema.safeParse('30').success).toBe(false);
  });

  it('rejects missing required first name', () => {
    expect(
      createApplicationSchema.safeParse({
        ...validPayload,
        firstName: '',
      }).success,
    ).toBe(false);
  });

  it('rejects missing required father name', () => {
    expect(
      createApplicationSchema.safeParse({
        ...validPayload,
        fatherName: '',
      }).success,
    ).toBe(false);
  });

  it('rejects setting both preferredPaceGroupId and requestedPagesPerDay', () => {
    expect(
      createApplicationSchema.safeParse({
        ...validPayload,
        preferredPaceGroupId: '123e4567-e89b-12d3-a456-426614174001',
        requestedPagesPerDay: 10,
      }).success,
    ).toBe(false);
  });

  it('rejects missing phone number', () => {
    expect(
      createApplicationSchema.safeParse({
        ...validPayload,
        phoneNumber: '',
      }).success,
    ).toBe(false);
  });

  it('rejects non-Ethiopian phone numbers', () => {
    expect(
      createApplicationSchema.safeParse({
        ...validPayload,
        phoneNumber: '+1234567890',
      }).success,
    ).toBe(false);
  });

  it('accepts Ethiopian phones with +251 or leading 0', () => {
    expect(
      createApplicationSchema.safeParse({
        ...validPayload,
        phoneNumber: '+251911234567',
      }).success,
    ).toBe(true);
    expect(
      createApplicationSchema.safeParse({
        ...validPayload,
        phoneNumber: '0911234567',
      }).success,
    ).toBe(true);
  });

  it('rejects invalid batch UUID', () => {
    expect(
      createApplicationSchema.safeParse({
        ...validPayload,
        batchId: 'not-a-uuid',
      }).success,
    ).toBe(false);
  });
});

describe('Application Service - createApplication', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.mocked(db.transaction).mockImplementation(
      (cb: unknown) => (cb as (tx: unknown) => unknown)(dbTx) as never,
    );

    vi.mocked(dbTx.query.profiles.findFirst).mockResolvedValue({
      id: 'profile-123',
      telegramUserId: BigInt(123456789),
      telegramUsername: 'janedoe',
    } as never);
  });

  const validAppInput = {
    firstName: 'Jane',
    fatherName: 'Doe',
    phoneNumber: '0911234567',
    batchId: '123e4567-e89b-12d3-a456-426614174000',
  };

  const mockBatch = {
    id: validAppInput.batchId,
    name: 'Batch 1',
    maxMembers: 50,
    paceGroupCount: 4,
    registrationOpen: true,
    autoApprove: true,
    createdBy: 'admin-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  function mockBatchQueries(batch: typeof mockBatch | null, activeCount = 0) {
    const forUpdateMock = vi.fn().mockResolvedValue(batch ? [batch] : []);

    const whereBatchMock = vi.fn().mockReturnValue({
      for: forUpdateMock,
    });

    const fromBatchMock = vi.fn().mockReturnValue({
      where: whereBatchMock,
    });

    const whereCountMock = vi.fn().mockResolvedValue([{ activeCount }]);

    const fromCountMock = vi.fn().mockReturnValue({
      where: whereCountMock,
    });

    let selectCallCount = 0;

    vi.mocked(dbTx.select).mockImplementation(() => {
      selectCallCount++;

      if (selectCallCount === 1) {
        return {
          from: fromBatchMock,
        } as unknown as ReturnType<typeof dbTx.select>;
      }

      return {
        from: fromCountMock,
      } as unknown as ReturnType<typeof dbTx.select>;
    });

    vi.mocked(dbTx.update).mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    } as unknown as ReturnType<typeof dbTx.update>);
  }

  it('creates an application and auto-approves when capacity is available', async () => {
    mockBatchQueries(mockBatch, 0);

    vi.mocked(dbTx.query.batchMemberships.findFirst).mockResolvedValue(
      undefined,
    );

    const insertedRecord = {
      id: 'app-123',
      profileId: 'profile-123',
      ...validAppInput,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    vi.mocked(dbTx.insert).mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([insertedRecord]),
      }),
    } as unknown as ReturnType<typeof dbTx.insert>);

    const result = await createApplication('profile-123', validAppInput);

    expect(result).toEqual({
      application: insertedRecord,
      outcome: 'active',
      placed: false,
    });

    expect(createBatchMembership).toHaveBeenCalledWith(
      'profile-123',
      validAppInput.batchId,
      'approved',
      dbTx,
    );

    expect(activateApproved).toHaveBeenCalledWith(
      'profile-123',
      validAppInput.batchId,
      null,
      'Activated: Telegram identity verified at application',
      dbTx,
    );

    expect(addToWaitlist).not.toHaveBeenCalled();
  });

  it('always auto-approves and activates when registration is open and capacity remains', async () => {
    mockBatchQueries(
      {
        ...mockBatch,
        autoApprove: false,
      },
      0,
    );

    vi.mocked(dbTx.query.batchMemberships.findFirst).mockResolvedValue(
      undefined,
    );

    const insertedRecord = {
      id: 'app-123',
      profileId: 'profile-123',
      ...validAppInput,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    vi.mocked(dbTx.insert).mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([insertedRecord]),
      }),
    } as unknown as ReturnType<typeof dbTx.insert>);

    const result = await createApplication('profile-123', validAppInput);

    expect(result).toEqual({
      application: insertedRecord,
      outcome: 'active',
      placed: false,
    });

    expect(createBatchMembership).toHaveBeenCalledWith(
      'profile-123',
      validAppInput.batchId,
      'approved',
      dbTx,
    );

    expect(activateApproved).toHaveBeenCalledWith(
      'profile-123',
      validAppInput.batchId,
      null,
      'Activated: Telegram identity verified at application',
      dbTx,
    );

    expect(addToWaitlist).not.toHaveBeenCalled();
  });

  it('rejects application when profile lacks a verified Telegram identity', async () => {
    mockBatchQueries(mockBatch, 0);
    vi.mocked(dbTx.query.profiles.findFirst).mockResolvedValue({
      id: 'profile-123',
      telegramUserId: null,
      telegramUsername: null,
    } as never);

    await expect(
      createApplication('profile-123', validAppInput),
    ).rejects.toThrow('Open the application from Telegram.');
  });

  it('throws ApplicationError if batch is not found', async () => {
    mockBatchQueries(null);

    await expect(
      createApplication('profile-123', validAppInput),
    ).rejects.toThrow(
      "Batch '123e4567-e89b-12d3-a456-426614174000' not found.",
    );
  });

  it('rejects duplicate application when user currently has a non-terminal membership', async () => {
    mockBatchQueries(mockBatch, 0);

    vi.mocked(dbTx.query.batchMemberships.findFirst).mockResolvedValue({
      id: 'mem-active',
      profileId: 'profile-123',
      batchId: validAppInput.batchId,
      status: 'applied',
      startDate: new Date(),
      endDate: null,
      removalReason: null,
      createdAt: new Date(),
    });

    await expect(
      createApplication('profile-123', validAppInput),
    ).rejects.toThrow(
      'You already have an active application or membership for a batch.',
    );
  });

  it('waitlists the user when registration is closed', async () => {
    mockBatchQueries(
      {
        ...mockBatch,
        registrationOpen: false,
      },
      0,
    );

    vi.mocked(dbTx.query.batchMemberships.findFirst).mockResolvedValue(
      undefined,
    );

    const insertedRecord = {
      id: 'app-123',
      profileId: 'profile-123',
      ...validAppInput,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    vi.mocked(dbTx.insert).mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([insertedRecord]),
      }),
    } as unknown as ReturnType<typeof dbTx.insert>);

    const result = await createApplication('profile-123', validAppInput);

    expect(result).toEqual({
      application: insertedRecord,
      outcome: 'waitlisted',
      placed: false,
    });

    expect(addToWaitlist).toHaveBeenCalledWith(
      'profile-123',
      validAppInput.batchId,
      dbTx,
    );

    expect(createBatchMembership).not.toHaveBeenCalled();

    expect(activateApproved).not.toHaveBeenCalled();
  });

  it("allows re-application when user membership is in terminal status 'rejected'", async () => {
    mockBatchQueries(mockBatch, 0);

    vi.mocked(dbTx.query.batchMemberships.findFirst).mockResolvedValue(
      undefined,
    );

    const updatedAppRecord = {
      id: 'app-123',
      profileId: 'profile-123',
      ...validAppInput,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    vi.mocked(dbTx.insert).mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([updatedAppRecord]),
      }),
    } as unknown as ReturnType<typeof dbTx.insert>);

    const result = await createApplication('profile-123', validAppInput);

    expect(result).toEqual({
      application: updatedAppRecord,
      outcome: 'active',
      placed: false,
    });

    expect(createBatchMembership).toHaveBeenCalled();
  });

  it("allows re-application when user membership is in terminal status 'removed'", async () => {
    mockBatchQueries(mockBatch, 0);

    vi.mocked(dbTx.query.batchMemberships.findFirst).mockResolvedValue(
      undefined,
    );

    const updatedAppRecord = {
      id: 'app-123',
      profileId: 'profile-123',
      ...validAppInput,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    vi.mocked(dbTx.insert).mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([updatedAppRecord]),
      }),
    } as unknown as ReturnType<typeof dbTx.insert>);

    const result = await createApplication('profile-123', validAppInput);

    expect(result).toEqual({
      application: updatedAppRecord,
      outcome: 'active',
      placed: false,
    });
  });
});

describe('Applications Schema Index Verification', () => {
  it('verifies applications.batchId index and unique_profile_batch_application_idx exist', () => {
    const config = getTableConfig(applications);

    const indexNames = config.indexes.map((index) => index.config.name);

    expect(indexNames).toContain('applications_batch_id_idx');

    expect(indexNames).toContain('unique_profile_batch_application_idx');
  });
});
