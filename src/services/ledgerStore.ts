import { APP_CONFIG } from '../config/env';
import type {
  CategorySummaryItem,
  LedgerQuery,
  LedgerQueryResult,
  LedgerTransaction,
  SortOption,
  TransactionType,
} from '../types/finance';

export interface LedgerStoreOptions {
  datasetSize?: number;
  pageSize?: number;
  maxQueryLength?: number;
  queryBudgetMs?: number;
  seed?: number;
}

export interface SanitizedQueryResult {
  value: string;
  hadControlChars: boolean;
  wasTruncated: boolean;
}

interface CategoryDefinition {
  name: string;
  type: TransactionType;
  minCents: number;
  maxCents: number;
  weight: number;
  merchants: readonly string[];
  notes: readonly string[];
}

const CATEGORIES: readonly CategoryDefinition[] = [
  {
    name: 'Salary',
    type: 'income',
    minCents: 240000,
    maxCents: 680000,
    weight: 3,
    merchants: ['Northstar Payroll', 'Meridian Systems', 'Harbor Labs Payroll'],
    notes: ['Bi-weekly payroll deposit', 'Direct deposit', 'Scheduled payroll'],
  },
  {
    name: 'Consulting',
    type: 'income',
    minCents: 45000,
    maxCents: 260000,
    weight: 2,
    merchants: ['Redwood Advisory', 'Cobalt Digital', 'Pacific Ventures'],
    notes: ['Retainer invoice', 'Architecture review', 'Milestone payout'],
  },
  {
    name: 'Dividends',
    type: 'income',
    minCents: 4500,
    maxCents: 65000,
    weight: 2,
    merchants: ['Vanguard Index Fund', 'Fidelity Treasury', 'Schwab Dividend ETF'],
    notes: ['Quarterly distribution', 'Reinvested payout', 'Bond coupon'],
  },
  {
    name: 'Refunds',
    type: 'income',
    minCents: 1200,
    maxCents: 28000,
    weight: 2,
    merchants: ['Transit Pass Credit', 'Retail Return', 'Insurance Adjustment'],
    notes: ['Statement credit', 'Returned item refund', 'Overpayment adjustment'],
  },
  {
    name: 'Housing',
    type: 'expense',
    minCents: 85000,
    maxCents: 295000,
    weight: 4,
    merchants: ['Bayview Properties', 'Metro Residential', 'Home Insurance Co'],
    notes: ['Monthly lease', 'Building assessment', 'Home policy'],
  },
  {
    name: 'Groceries',
    type: 'expense',
    minCents: 1800,
    maxCents: 19500,
    weight: 22,
    merchants: ['Whole Foods Market', 'Trader Joes', 'Sprouts Farmers', 'Fresh Thyme'],
    notes: ['Weekly groceries', 'Fresh produce', 'Pantry restock'],
  },
  {
    name: 'Dining',
    type: 'expense',
    minCents: 900,
    maxCents: 14500,
    weight: 16,
    merchants: ['Blue Bottle Coffee', 'Sweetgreen', 'Tartine Bakery', 'Nopa Kitchen', 'Sightglass'],
    notes: ['Team lunch', 'Morning espresso', 'Weekend dinner'],
  },
  {
    name: 'Utilities',
    type: 'expense',
    minCents: 3500,
    maxCents: 26000,
    weight: 8,
    merchants: ['PG&E Electric', 'Sonic Fiber', 'Municipal Water', 'City Gas Co'],
    notes: ['Monthly statement', 'Auto-pay utility', 'Service period charge'],
  },
  {
    name: 'Transport',
    type: 'expense',
    minCents: 750,
    maxCents: 11500,
    weight: 14,
    merchants: ['Clipper Transit', 'Shell Station', 'Lyft Ride', 'City Parking'],
    notes: ['Commute fare', 'Fuel refill', 'Airport transfer'],
  },
  {
    name: 'Software',
    type: 'expense',
    minCents: 1000,
    maxCents: 9800,
    weight: 8,
    merchants: ['Cloudflare Pro', '1Password Family', 'Linear Workspace', 'Notion Plus', 'GitHub'],
    notes: ['Annual seat renewal', 'Monthly subscription', 'Workspace plan'],
  },
  {
    name: 'Healthcare',
    type: 'expense',
    minCents: 1500,
    maxCents: 38000,
    weight: 6,
    merchants: ['One Medical', 'CVS Pharmacy', 'Vision Center', 'Dental Studio'],
    notes: ['Clinic copay', 'Prescription refill', 'Preventive checkup'],
  },
  {
    name: 'Travel',
    type: 'expense',
    minCents: 8500,
    maxCents: 112000,
    weight: 4,
    merchants: ['Alaska Airlines', 'United Airlines', 'Ace Hotel', 'Amtrak'],
    notes: ['Round-trip ticket', 'Lodging reservation', 'Regional rail'],
  },
  {
    name: 'Education',
    type: 'expense',
    minCents: 2400,
    maxCents: 42000,
    weight: 4,
    merchants: ['O Reilly Learning', 'University Press', 'Coursera Plus', 'Independent Books'],
    notes: ['Technical book', 'Course enrollment', 'Reference material'],
  },
  {
    name: 'Entertainment',
    type: 'expense',
    minCents: 1200,
    maxCents: 12500,
    weight: 5,
    merchants: ['Alamo Drafthouse', 'Spotify Duo', 'Museum Membership', 'Symphony Hall'],
    notes: ['Evening tickets', 'Media subscription', 'Annual pass'],
  },
];

const ACCOUNTS = ['Checking • 4821', 'Treasury • 1094', 'Visa Signature • 7310', 'Joint Card • 5528'] as const;

const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g;
const WHITESPACE_COLLAPSE_REGEX = /\s+/g;

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildWeightedCategoryLookup(): number[] {
  const table: number[] = [];
  CATEGORIES.forEach((cat, index) => {
    for (let i = 0; i < cat.weight; i++) {
      table.push(index);
    }
  });
  return table;
}

function buildDateCatalog(daySpan = 730): { ints: Int32Array; strings: string[] } {
  const ints = new Int32Array(daySpan);
  const strings: string[] = new Array(daySpan);
  const anchorUtc = Date.UTC(2026, 11, 28);
  const dayMs = 86_400_000;

  for (let i = 0; i < daySpan; i++) {
    const dt = new Date(anchorUtc - i * dayMs);
    const year = dt.getUTCFullYear();
    const month = dt.getUTCMonth() + 1;
    const day = dt.getUTCDate();
    ints[i] = year * 10000 + month * 100 + day;
    strings[i] = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  return { ints, strings };
}

function parseDateInputToInt(value: string | undefined): number | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    return null;
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return year * 10000 + month * 100 + day;
}

export function sanitizeTextInput(raw: string): string {
  return raw.replace(CONTROL_CHAR_REGEX, ' ').replace(WHITESPACE_COLLAPSE_REGEX, ' ').trim();
}

export function sanitizeQuery(raw: string | undefined, maxLength: number): SanitizedQueryResult {
  if (!raw) {
    return { value: '', hadControlChars: false, wasTruncated: false };
  }
  const hadControlChars = CONTROL_CHAR_REGEX.test(raw);
  CONTROL_CHAR_REGEX.lastIndex = 0;

  const cleaned = raw
    .replace(CONTROL_CHAR_REGEX, ' ')
    .replace(WHITESPACE_COLLAPSE_REGEX, ' ')
    .trim();

  const safeMax = Math.max(1, maxLength);
  if (cleaned.length > safeMax) {
    return {
      value: cleaned.slice(0, safeMax).trimEnd(),
      hadControlChars,
      wasTruncated: true,
    };
  }

  return {
    value: cleaned,
    hadControlChars,
    wasTruncated: false,
  };
}

export class LedgerStore {
  readonly datasetSize: number;
  readonly defaultPageSize: number;
  readonly maxQueryLength: number;
  readonly queryBudgetMs: number;
  readonly seedMs: number;
  readonly categories: readonly string[];
  readonly minDate: string;
  readonly maxDate: string;

  // Structure-of-Arrays (SoA) for cache-friendly, low-GC scanning across 70,000 rows
  private readonly dateIndex: Uint16Array;
  private readonly dateInt: Int32Array;
  private readonly typeCode: Uint8Array; // 1 = income, 0 = expense
  private readonly categoryIndex: Uint8Array;
  private readonly accountIndex: Uint8Array;
  private readonly merchantIndex: Uint8Array;
  private readonly noteIndex: Uint8Array;
  private readonly amountCents: Int32Array;
  private readonly dateCatalogInts: Int32Array;
  private readonly dateCatalogStrings: string[];

  // Pre-sorted descending by dateInt for O(N) default & date_asc traversal
  private readonly orderByDateDesc: Int32Array;
  // Pre-computed lowercase search blobs to avoid per-query string allocation
  private readonly searchBlobs: string[];

  constructor(options: LedgerStoreOptions = {}) {
    const startedAt = nowMs();

    this.datasetSize = options.datasetSize ?? APP_CONFIG.datasetSize;
    this.defaultPageSize = options.pageSize ?? APP_CONFIG.pageSize;
    this.maxQueryLength = options.maxQueryLength ?? APP_CONFIG.maxQueryLength;
    this.queryBudgetMs = options.queryBudgetMs ?? APP_CONFIG.queryBudgetMs;
    this.categories = CATEGORIES.map((c) => c.name);

    const daySpan = 730;
    const dateCatalog = buildDateCatalog(daySpan);
    this.dateCatalogInts = dateCatalog.ints;
    this.dateCatalogStrings = dateCatalog.strings;
    this.maxDate = dateCatalog.strings[0];
    this.minDate = dateCatalog.strings[daySpan - 1];

    const n = this.datasetSize;
    this.dateIndex = new Uint16Array(n);
    this.dateInt = new Int32Array(n);
    this.typeCode = new Uint8Array(n);
    this.categoryIndex = new Uint8Array(n);
    this.accountIndex = new Uint8Array(n);
    this.merchantIndex = new Uint8Array(n);
    this.noteIndex = new Uint8Array(n);
    this.amountCents = new Int32Array(n);
    this.searchBlobs = new Array<string>(n);

    const rng = mulberry32(options.seed ?? 20261228);
    const weightedCats = buildWeightedCategoryLookup();
    const weightLen = weightedCats.length;
    const accountLen = ACCOUNTS.length;

    // Precompute lowercase dictionary strings so seeding avoids repeated .toLowerCase() calls
    const categorySearchDict = CATEGORIES.map((cat) => ({
      catLower: cat.name.toLowerCase(),
      typeLower: cat.type,
      merchantsLower: cat.merchants.map((m) => m.toLowerCase()),
      notesLower: cat.notes.map((note) => note.toLowerCase()),
    }));
    const accountLowerDict = ACCOUNTS.map((a) => a.toLowerCase());

    const dayBuckets = new Int32Array(daySpan);

    for (let i = 0; i < n; i++) {
      const catIdx = weightedCats[Math.floor(rng() * weightLen)];
      const cat = CATEGORIES[catIdx];
      const catDict = categorySearchDict[catIdx];

      const dIdx = Math.floor(rng() * daySpan);
      const mIdx = Math.floor(rng() * cat.merchants.length);
      const noteIdx = Math.floor(rng() * cat.notes.length);
      const accIdx = Math.floor(rng() * accountLen);
      const amount = cat.minCents + Math.floor(rng() * (cat.maxCents - cat.minCents + 1));

      this.dateIndex[i] = dIdx;
      this.dateInt[i] = dateCatalog.ints[dIdx];
      dayBuckets[dIdx]++;
      this.typeCode[i] = cat.type === 'income' ? 1 : 0;
      this.categoryIndex[i] = catIdx;
      this.accountIndex[i] = accIdx;
      this.merchantIndex[i] = mIdx;
      this.noteIndex[i] = noteIdx;
      this.amountCents[i] = amount;

      this.searchBlobs[i] =
        `${catDict.merchantsLower[mIdx]} ${catDict.catLower} ${accountLowerDict[accIdx]} ${catDict.notesLower[noteIdx]} ${catDict.typeLower}`;
    }

    // Counting sort by dayIndex (0 = newest date, 729 = oldest date) in O(N + daySpan)
    const offsets = new Int32Array(daySpan);
    let running = 0;
    for (let d = 0; d < daySpan; d++) {
      offsets[d] = running;
      running += dayBuckets[d];
    }
    this.orderByDateDesc = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const d = this.dateIndex[i];
      const pos = offsets[d]++;
      this.orderByDateDesc[pos] = i;
    }

    this.seedMs = nowMs() - startedAt;
  }

  private materializeRow(idx: number): LedgerTransaction {
    const catIdx = this.categoryIndex[idx];
    const cat = CATEGORIES[catIdx];
    const dIdx = this.dateIndex[idx];
    const cents = this.amountCents[idx];

    return {
      id: `TX-${String(idx + 1).padStart(6, '0')}`,
      date: this.dateCatalogStrings[dIdx],
      dateInt: this.dateCatalogInts[dIdx],
      merchant: sanitizeTextInput(cat.merchants[this.merchantIndex[idx]]),
      category: cat.name,
      account: ACCOUNTS[this.accountIndex[idx]],
      note: sanitizeTextInput(cat.notes[this.noteIndex[idx]]),
      type: cat.type,
      amountCents: cents,
      amount: cents / 100,
    };
  }

  query(input: LedgerQuery = {}): LedgerQueryResult {
    const startedAt = nowMs();

    const sanitized = sanitizeQuery(input.search, this.maxQueryLength);
    const searchLower = sanitized.value.toLowerCase();
    const hasSearch = searchLower.length > 0;
    const exactTxMatch = hasSearch ? /^tx-(\d{6})$/.exec(searchLower) : null;
    const exactTxIdx = exactTxMatch ? Number.parseInt(exactTxMatch[1], 10) - 1 : -1;
    const isIdSearch = hasSearch && searchLower.startsWith('tx-') && exactTxIdx < 0;
    const txNeedle = isIdSearch ? searchLower.slice(3) : '';

    const typeFilter = input.type ?? 'all';
    const wantIncome = typeFilter === 'income';
    const wantExpense = typeFilter === 'expense';
    const filterByType = wantIncome || wantExpense;

    const categoryFilter = input.category && input.category !== 'All' ? input.category : '';
    const categoryFilterIdx = categoryFilter
      ? CATEGORIES.findIndex((c) => c.name === categoryFilter)
      : -1;
    const filterByCategory = categoryFilterIdx >= 0;
    const invalidCategory = categoryFilter !== '' && categoryFilterIdx === -1;

    const fromInt = parseDateInputToInt(input.fromDate);
    const toInt = parseDateInputToInt(input.toDate);
    const filterByFrom = fromInt !== null;
    const filterByTo = toInt !== null;

    const sort: SortOption = input.sort ?? 'date_desc';
    const safePageSize = Math.min(200, Math.max(5, Math.floor(input.pageSize ?? this.defaultPageSize)));

    let totalIncomeCents = 0;
    let totalExpenseCents = 0;
    const catTotals = new Float64Array(CATEGORIES.length);
    const catCounts = new Int32Array(CATEGORIES.length);

    const matched: number[] = [];

    if (!invalidCategory) {
      const order = this.orderByDateDesc;
      const n = order.length;
      const reverseScan = sort === 'date_asc';

      for (let step = 0; step < n; step++) {
        const idx = reverseScan ? order[n - 1 - step] : order[step];

        if (filterByType) {
          const isInc = this.typeCode[idx] === 1;
          if (wantIncome && !isInc) continue;
          if (wantExpense && isInc) continue;
        }

        if (filterByCategory && this.categoryIndex[idx] !== categoryFilterIdx) {
          continue;
        }

        const dInt = this.dateInt[idx];
        if (filterByFrom && dInt < (fromInt as number)) continue;
        if (filterByTo && dInt > (toInt as number)) continue;

        if (hasSearch) {
          if (exactTxIdx >= 0) {
            if (idx !== exactTxIdx) continue;
          } else if (isIdSearch) {
            const numStr = String(idx + 1).padStart(6, '0');
            if (!numStr.includes(txNeedle) && !this.searchBlobs[idx].includes(searchLower)) {
              continue;
            }
          } else if (!this.searchBlobs[idx].includes(searchLower)) {
            continue;
          }
        }

        matched.push(idx);
        const cents = this.amountCents[idx];
        if (this.typeCode[idx] === 1) {
          totalIncomeCents += cents;
        } else {
          totalExpenseCents += cents;
        }
        const cIdx = this.categoryIndex[idx];
        catTotals[cIdx] += cents;
        catCounts[cIdx]++;
      }
    }

    if (sort === 'amount_desc') {
      matched.sort((a, b) => this.amountCents[b] - this.amountCents[a] || this.dateInt[b] - this.dateInt[a]);
    } else if (sort === 'amount_asc') {
      matched.sort((a, b) => this.amountCents[a] - this.amountCents[b] || this.dateInt[b] - this.dateInt[a]);
    }

    const totalCount = matched.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
    const rawPage = Math.floor(input.page ?? 1);
    const page = Number.isFinite(rawPage) ? Math.min(totalPages, Math.max(1, rawPage)) : 1;

    const start = (page - 1) * safePageSize;
    const end = Math.min(totalCount, start + safePageSize);
    const items: LedgerTransaction[] = new Array(Math.max(0, end - start));
    for (let i = start; i < end; i++) {
      items[i - start] = this.materializeRow(matched[i]);
    }

    const netBalanceCents = totalIncomeCents - totalExpenseCents;
    const savingsRate =
      totalIncomeCents > 0 ? Math.max(-100, Math.min(100, (netBalanceCents / totalIncomeCents) * 100)) : 0;
    const averageTransaction =
      totalCount > 0 ? (totalIncomeCents + totalExpenseCents) / 100 / totalCount : 0;

    const topExpenseCategories: CategorySummaryItem[] = [];
    for (let cIdx = 0; cIdx < CATEGORIES.length; cIdx++) {
      const cat = CATEGORIES[cIdx];
      if (cat.type === 'expense' && catTotals[cIdx] > 0) {
        topExpenseCategories.push({
          category: cat.name,
          totalCents: catTotals[cIdx],
          total: catTotals[cIdx] / 100,
          count: catCounts[cIdx],
          sharePercent: totalExpenseCents > 0 ? (catTotals[cIdx] / totalExpenseCents) * 100 : 0,
          type: 'expense',
        });
      }
    }
    topExpenseCategories.sort((a, b) => b.totalCents - a.totalCents);

    const queryMs = nowMs() - startedAt;

    return {
      items,
      totalCount,
      page,
      pageSize: safePageSize,
      totalPages,
      sanitizedSearch: sanitized.value,
      searchWasTruncated: sanitized.wasTruncated,
      searchHadControlChars: sanitized.hadControlChars,
      summary: {
        matchedCount: totalCount,
        totalIncomeCents,
        totalExpenseCents,
        netBalanceCents,
        totalIncome: totalIncomeCents / 100,
        totalExpense: totalExpenseCents / 100,
        netBalance: netBalanceCents / 100,
        savingsRate,
        averageTransaction,
        topExpenseCategories: topExpenseCategories.slice(0, 5),
      },
      queryMs,
      withinBudget: queryMs <= this.queryBudgetMs,
    };
  }
}

let singletonStore: LedgerStore | null = null;

export function getLedgerStore(): LedgerStore {
  if (!singletonStore) {
    singletonStore = new LedgerStore({
      datasetSize: APP_CONFIG.datasetSize,
      pageSize: APP_CONFIG.pageSize,
      maxQueryLength: APP_CONFIG.maxQueryLength,
      queryBudgetMs: APP_CONFIG.queryBudgetMs,
    });
  }
  return singletonStore;
}
