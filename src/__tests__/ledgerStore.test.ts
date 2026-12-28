import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../config/env';
import { LedgerStore, sanitizeQuery } from '../services/ledgerStore';
import { escapeCsvCell } from '../utils/format';

const DATASET_SIZE = DEFAULT_CONFIG.datasetSize; // 70,000
const SEED_BUDGET_MS = DEFAULT_CONFIG.seedBudgetMs;
const QUERY_BUDGET_MS = DEFAULT_CONFIG.queryBudgetMs;

describe('query sanitization and CSV safety', () => {
  it('strips control characters, collapses whitespace, trims, and clamps length', () => {
    const dirty = '  \u0000Whole\u0007\n\tFoods\u001F   Market\u200B  extra   characters  ';
    const result = sanitizeQuery(dirty, 18);

    expect(result.hadControlChars).toBe(true);
    expect(result.wasTruncated).toBe(true);
    expect(result.value).toBe('Whole Foods Market');
    expect(result.value.length).toBeLessThanOrEqual(18);
  });

  it('handles empty and clean inputs cleanly', () => {
    expect(sanitizeQuery('', 64)).toEqual({
      value: '',
      hadControlChars: false,
      wasTruncated: false,
    });
    expect(sanitizeQuery('  Salary  ', 64)).toEqual({
      value: 'Salary',
      hadControlChars: false,
      wasTruncated: false,
    });
  });

  it('neutralizes CSV formula injection payloads and escapes quotes', () => {
    expect(escapeCsvCell('=CMD|"/C calc"!A0')).toBe('"\'=CMD|""/C calc""!A0"');
    expect(escapeCsvCell('+1+1')).toBe("'+1+1");
    expect(escapeCsvCell('Normal Merchant')).toBe('Normal Merchant');
  });
});

describe('LedgerStore 70,000-row indexing, filtering, aggregation, and timing budgets', () => {
  const store = new LedgerStore({
    datasetSize: DATASET_SIZE,
    pageSize: DEFAULT_CONFIG.pageSize,
    maxQueryLength: DEFAULT_CONFIG.maxQueryLength,
    queryBudgetMs: QUERY_BUDGET_MS,
    seed: 20261228,
  });

  it('seeds 70,000 transactions deterministically within seedBudgetMs', () => {
    expect(store.datasetSize).toBe(70000);
    expect(store.seedMs).toBeGreaterThanOrEqual(0);
    expect(store.seedMs).toBeLessThanOrEqual(SEED_BUDGET_MS);

    const repeatStore = new LedgerStore({ datasetSize: 200, seed: 20261228 });
    const a = repeatStore.query({ page: 1, pageSize: 5 }).items;
    const repeatStore2 = new LedgerStore({ datasetSize: 200, seed: 20261228 });
    const b = repeatStore2.query({ page: 1, pageSize: 5 }).items;
    expect(a).toEqual(b);
  });

  it('computes accurate income, expense, and net aggregations within queryBudgetMs', () => {
    const allResult = store.query({ page: 1, pageSize: 25 });
    const incomeResult = store.query({ type: 'income', page: 1, pageSize: 25 });
    const expenseResult = store.query({ type: 'expense', page: 1, pageSize: 25 });

    expect(allResult.totalCount).toBe(70000);
    expect(incomeResult.totalCount + expenseResult.totalCount).toBe(70000);
    expect(incomeResult.summary.totalIncomeCents).toBe(allResult.summary.totalIncomeCents);
    expect(expenseResult.summary.totalExpenseCents).toBe(allResult.summary.totalExpenseCents);
    expect(allResult.summary.netBalanceCents).toBe(
      allResult.summary.totalIncomeCents - allResult.summary.totalExpenseCents
    );

    expect(allResult.queryMs).toBeLessThanOrEqual(QUERY_BUDGET_MS);
    expect(allResult.withinBudget).toBe(true);
    expect(incomeResult.withinBudget).toBe(true);
    expect(expenseResult.withinBudget).toBe(true);
  });

  it('filters by sanitized search query, category, and date range and clamps pagination safely', () => {
    const filtered = store.query({
      search: '\u0001  whole foods  \n',
      category: 'Groceries',
      fromDate: '2026-01-01',
      toDate: '2026-12-28',
      sort: 'date_desc',
      page: 999999,
      pageSize: 25,
    });

    expect(filtered.sanitizedSearch).toBe('whole foods');
    expect(filtered.searchHadControlChars).toBe(true);
    expect(filtered.totalCount).toBeGreaterThan(0);
    expect(filtered.page).toBe(filtered.totalPages);
    expect(filtered.items.every((tx) => tx.category === 'Groceries')).toBe(true);
    expect(
      filtered.items.every((tx) => tx.merchant.toLowerCase().includes('whole foods'))
    ).toBe(true);
    expect(filtered.items.every((tx) => tx.date >= '2026-01-01' && tx.date <= '2026-12-28')).toBe(
      true
    );
    expect(filtered.queryMs).toBeLessThanOrEqual(QUERY_BUDGET_MS);
  });

  it('supports sorting by date and amount accurately and handles empty matches gracefully', () => {
    const highest = store.query({ sort: 'amount_desc', page: 1, pageSize: 10 });
    for (let i = 1; i < highest.items.length; i++) {
      expect(highest.items[i - 1].amountCents).toBeGreaterThanOrEqual(highest.items[i].amountCents);
    }

    const empty = store.query({ search: 'zzz_nonexistent_merchant_999', page: 0, pageSize: 25 });
    expect(empty.totalCount).toBe(0);
    expect(empty.items).toEqual([]);
    expect(empty.page).toBe(1);
    expect(empty.totalPages).toBe(1);
    expect(empty.summary.netBalanceCents).toBe(0);
  });

  it('supports transaction ID lookup and oldest-first ordering', () => {
    const oldest = store.query({ sort: 'date_asc', page: 1, pageSize: 10 });
    for (let i = 1; i < oldest.items.length; i++) {
      expect(oldest.items[i - 1].dateInt).toBeLessThanOrEqual(oldest.items[i].dateInt);
    }

    const byId = store.query({ search: 'TX-000042', page: 1, pageSize: 10 });
    expect(byId.items.some((item) => item.id === 'TX-000042')).toBe(true);
  });
});
