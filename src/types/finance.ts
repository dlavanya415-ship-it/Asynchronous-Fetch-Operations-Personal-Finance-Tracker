export type TransactionType = 'income' | 'expense';
export type TransactionFilterType = 'all' | TransactionType;
export type SortOption = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';

export interface LedgerTransaction {
  id: string;
  date: string;
  dateInt: number;
  merchant: string;
  category: string;
  account: string;
  note: string;
  type: TransactionType;
  amountCents: number;
  amount: number;
}

export interface LedgerQuery {
  search?: string;
  type?: TransactionFilterType;
  category?: string;
  fromDate?: string;
  toDate?: string;
  sort?: SortOption;
  page?: number;
  pageSize?: number;
}

export interface CategorySummaryItem {
  category: string;
  totalCents: number;
  total: number;
  count: number;
  sharePercent: number;
  type: TransactionType;
}

export interface LedgerSummary {
  matchedCount: number;
  totalIncomeCents: number;
  totalExpenseCents: number;
  netBalanceCents: number;
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  savingsRate: number;
  averageTransaction: number;
  topExpenseCategories: CategorySummaryItem[];
}

export interface LedgerQueryResult {
  items: LedgerTransaction[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  sanitizedSearch: string;
  searchWasTruncated: boolean;
  searchHadControlChars: boolean;
  summary: LedgerSummary;
  queryMs: number;
  withinBudget: boolean;
}

export interface ContextCardMetric {
  label: string;
  value: string;
}

export type ContextCardSource = 'live' | 'fallback';

export type ContextErrorCode =
  | 'timeout'
  | 'network'
  | 'http_error'
  | 'invalid_schema'
  | 'disallowed_url'
  | 'simulated_outage';

export interface ContextCardItem {
  id: 'weather' | 'fx';
  title: string;
  subtitle: string;
  source: ContextCardSource;
  headlineValue: string;
  headlineLabel: string;
  metrics: ContextCardMetric[];
  statusNote: string;
  errorCode?: ContextErrorCode;
  latencyMs: number;
  attempts: number;
  fetchedAt: string;
  endpointHost: string;
}

export interface ExternalContextResult {
  cards: ContextCardItem[];
  totalLatencyMs: number;
  liveCount: number;
  fallbackCount: number;
  updatedAt: string;
}
