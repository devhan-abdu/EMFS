import { vi } from 'vitest';

export function attachEmptyPaceAdminEligibilityQuery(executor: object): void {
  const state = executor as {
    select?: unknown;
    update?: unknown;
  };
  if (typeof state.select !== 'function') {
    throw new Error('Mock executor must provide select().');
  }

  const originalSelect = state.select as (...args: unknown[]) => unknown;
  const emptyAdminQuery = {
    innerJoin: () => emptyAdminQuery,
    where: () => ({ orderBy: () => Promise.resolve([]) }),
  };

  state.select = vi.fn((...args: unknown[]) => {
    const selection = originalSelect(...args) as {
      from: (...fromArgs: unknown[]) => unknown;
    };
    const originalFrom = selection.from;
    selection.from = (...fromArgs: unknown[]) => {
      const query = originalFrom(...fromArgs) as Record<string, unknown>;
      query.innerJoin = () => emptyAdminQuery;
      return query;
    };
    return selection;
  });

  const originalUpdate =
    typeof state.update === 'function'
      ? (state.update as (...args: unknown[]) => unknown)
      : () => undefined;
  state.update = vi.fn((...args: unknown[]) => {
    const result = originalUpdate(...args);
    if (typeof result === 'object' && result !== null) return result;
    return { set: () => ({ where: () => Promise.resolve([]) }) };
  });
}
