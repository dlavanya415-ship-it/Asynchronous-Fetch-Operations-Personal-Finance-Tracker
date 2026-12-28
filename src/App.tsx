import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExternalContextList } from './components/ExternalContextList';
import { FilterControls } from './components/FilterControls';
import { KpiCards } from './components/KpiCards';
import { LedgerTable } from './components/LedgerTable';
import { APP_CONFIG } from './config/env';
import { loadExternalContext } from './services/asyncApiClient';
import { getLedgerStore } from './services/ledgerStore';
import type {
  ExternalContextResult,
  SortOption,
  TransactionFilterType,
} from './types/finance';
import { escapeCsvCell, formatCount, formatMs } from './utils/format';

export default function App() {
  const store = useMemo(() => getLedgerStore(), []);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TransactionFilterType>('all');
  const [category, setCategory] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sort, setSort] = useState<SortOption>('date_desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(APP_CONFIG.pageSize);

  const [contextData, setContextData] = useState<ExternalContextResult | null>(null);
  const [contextLoading, setContextLoading] = useState(true);
  const [simulateOutage, setSimulateOutage] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setContextLoading(true);

    loadExternalContext({
      config: APP_CONFIG,
      signal: controller.signal,
      simulateOutage,
    })
      .then((result) => {
        if (active) {
          setContextData(result);
        }
      })
      .catch(() => {
        // loadExternalContext handles all fetch errors internally and returns fallback cards.
      })
      .finally(() => {
        if (active) {
          setContextLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [simulateOutage, refreshTick]);

  const queryResult = useMemo(
    () =>
      store.query({
        search,
        type: typeFilter,
        category,
        fromDate,
        toDate,
        sort,
        page,
        pageSize,
      }),
    [store, search, typeFilter, category, fromDate, toDate, sort, page, pageSize]
  );

  const hasActiveFilters =
    search !== '' ||
    typeFilter !== 'all' ||
    category !== 'All' ||
    fromDate !== '' ||
    toDate !== '' ||
    sort !== 'date_desc';

  const handleSearchChange = useCallback((value: string) => {
    setSearch(value);
    setPage(1);
  }, []);

  const handleTypeChange = useCallback((value: TransactionFilterType) => {
    setTypeFilter(value);
    setPage(1);
  }, []);

  const handleCategoryChange = useCallback((value: string) => {
    setCategory(value);
    setPage(1);
  }, []);

  const handleFromDateChange = useCallback((value: string) => {
    setFromDate(value);
    setPage(1);
  }, []);

  const handleToDateChange = useCallback((value: string) => {
    setToDate(value);
    setPage(1);
  }, []);

  const handleSortChange = useCallback((value: SortOption) => {
    setSort(value);
    setPage(1);
  }, []);

  const handlePageSizeChange = useCallback((nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearch('');
    setTypeFilter('all');
    setCategory('All');
    setFromDate('');
    setToDate('');
    setSort('date_desc');
    setPage(1);
  }, []);

  const handleRefreshContext = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  const handleToggleSimulateOutage = useCallback(() => {
    setSimulateOutage((prev) => !prev);
  }, []);

  const handleExportCsv = useCallback(() => {
    const headers = ['ID', 'Date', 'Merchant', 'Category', 'Account', 'Type', 'Note', 'AmountUSD'];
    const rows = queryResult.items.map((tx) =>
      [
        tx.id,
        tx.date,
        tx.merchant,
        tx.category,
        tx.account,
        tx.type,
        tx.note,
        (tx.type === 'income' ? tx.amount : -tx.amount).toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    const csvContent = [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `clearledger-page-${queryResult.page}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, [queryResult]);

  const seedWithinBudget = store.seedMs <= APP_CONFIG.seedBudgetMs;

  return (
    <ErrorBoundary sectionName="Application workspace">
      <div className="min-h-screen bg-[#F6F7F9] text-slate-900">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-3.5">
            <a
              href="#overview"
              className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700"
            >
              Clearledger
            </a>

            <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
              <a
                href="#overview"
                className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0"
              >
                Overview
              </a>
              <a
                href="#external-context"
                className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0"
              >
                External Data
              </a>
              <a
                href="#transactions"
                className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0"
              >
                Transactions
              </a>
              <a
                href="#budgets"
                className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0"
              >
                Performance
              </a>
            </nav>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-[1280px] space-y-10 px-6 py-8">
          <section id="overview" className="space-y-6">
            <div className="space-y-2">
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]">
                Personal Finance Ledger
              </h1>
              <p className="text-sm text-slate-600 tabular-nums">
                {formatCount(store.datasetSize)} transactions indexed across 24 months
                <span className="mx-2 text-slate-300" aria-hidden="true">
                  ·
                </span>
                Seeded in {formatMs(store.seedMs)}
                <span className="mx-2 text-slate-300" aria-hidden="true">
                  ·
                </span>
                Last query {formatMs(queryResult.queryMs)}
                <span className="mx-2 text-slate-300" aria-hidden="true">
                  ·
                </span>
                Environment: {APP_CONFIG.appEnv}
              </p>
            </div>

            <ErrorBoundary sectionName="Financial summary">
              <KpiCards summary={queryResult.summary} totalDatasetSize={store.datasetSize} />
            </ErrorBoundary>
          </section>

          <ErrorBoundary sectionName="External context">
            <ExternalContextList
              data={contextData}
              loading={contextLoading}
              simulateOutage={simulateOutage}
              onRefresh={handleRefreshContext}
              onToggleSimulateOutage={handleToggleSimulateOutage}
            />
          </ErrorBoundary>

          <section id="transactions" aria-labelledby="transactions-heading" className="space-y-4">
            <div>
              <h2 id="transactions-heading" className="text-lg font-semibold text-slate-900">
                Ledger Transactions
              </h2>
              <p className="mt-0.5 text-sm text-slate-600">
                Filter by merchant, category, account, type, or date window. Queries are trimmed,
                sanitized, and length-clamped to {APP_CONFIG.maxQueryLength} characters.
              </p>
            </div>

            <ErrorBoundary sectionName="Transaction table">
              <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
                <FilterControls
                  search={search}
                  maxQueryLength={APP_CONFIG.maxQueryLength}
                  searchWasTruncated={queryResult.searchWasTruncated}
                  searchHadControlChars={queryResult.searchHadControlChars}
                  typeFilter={typeFilter}
                  category={category}
                  categories={store.categories}
                  fromDate={fromDate}
                  toDate={toDate}
                  minDate={store.minDate}
                  maxDate={store.maxDate}
                  sort={sort}
                  hasActiveFilters={hasActiveFilters}
                  onSearchChange={handleSearchChange}
                  onTypeChange={handleTypeChange}
                  onCategoryChange={handleCategoryChange}
                  onFromDateChange={handleFromDateChange}
                  onToDateChange={handleToDateChange}
                  onSortChange={handleSortChange}
                  onReset={handleResetFilters}
                />

                <LedgerTable
                  result={queryResult}
                  pageSize={pageSize}
                  queryBudgetMs={APP_CONFIG.queryBudgetMs}
                  onPageChange={setPage}
                  onPageSizeChange={handlePageSizeChange}
                  onResetFilters={handleResetFilters}
                />
              </div>
            </ErrorBoundary>
          </section>

          <section id="budgets" aria-labelledby="performance-heading" className="space-y-4">
            <div>
              <h2 id="performance-heading" className="text-lg font-semibold text-slate-900">
                Runtime Budgets and Safeguards
              </h2>
              <p className="mt-0.5 text-sm text-slate-600">
                Active configuration bound from environment files and measured against current
                session timings.
              </p>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <dl className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
                <div className="p-5">
                  <dt className="text-xs font-medium text-slate-500">Seed timing</dt>
                  <dd className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {formatMs(store.seedMs)}
                  </dd>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    Budget {APP_CONFIG.seedBudgetMs} ms ·{' '}
                    <span className={seedWithinBudget ? 'text-emerald-700' : 'text-amber-700'}>
                      {seedWithinBudget ? 'Within budget' : 'Over budget'}
                    </span>
                  </p>
                </div>

                <div className="p-5">
                  <dt className="text-xs font-medium text-slate-500">Query timing</dt>
                  <dd className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {formatMs(queryResult.queryMs)}
                  </dd>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    Budget {APP_CONFIG.queryBudgetMs} ms ·{' '}
                    <span
                      className={queryResult.withinBudget ? 'text-emerald-700' : 'text-amber-700'}
                    >
                      {queryResult.withinBudget ? 'Within budget' : 'Over budget'}
                    </span>
                  </p>
                </div>

                <div className="p-5">
                  <dt className="text-xs font-medium text-slate-500">Retry policy</dt>
                  <dd className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {APP_CONFIG.fetchMaxRetries} retries
                  </dd>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    Timeout {APP_CONFIG.fetchTimeoutMs} ms · Backoff {APP_CONFIG.fetchBaseBackoffMs}{' '}
                    ms
                  </p>
                </div>

                <div className="p-5">
                  <dt className="text-xs font-medium text-slate-500">Allowed API hosts</dt>
                  <dd className="mt-1.5 font-mono text-sm font-semibold text-slate-900">
                    HTTPS only
                  </dd>
                  <p className="mt-1 truncate text-xs text-slate-500">
                    {APP_CONFIG.allowedApiHosts.join(', ')}
                  </p>
                </div>
              </dl>
            </div>
          </section>
        </main>

        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-[1280px] flex-col gap-2 px-6 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <span>Clearledger Personal Finance Tracker</span>
            <span>Client-side ledger dataset · Public HTTPS feeds with fallback snapshots</span>
          </div>
        </footer>
      </div>
    </ErrorBoundary>
  );
}
