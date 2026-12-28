import { Search, X } from 'lucide-react';
import type { SortOption, TransactionFilterType } from '../types/finance';

interface FilterControlsProps {
  search: string;
  maxQueryLength: number;
  searchWasTruncated: boolean;
  searchHadControlChars: boolean;
  typeFilter: TransactionFilterType;
  category: string;
  categories: readonly string[];
  fromDate: string;
  toDate: string;
  minDate: string;
  maxDate: string;
  sort: SortOption;
  hasActiveFilters: boolean;
  onSearchChange: (value: string) => void;
  onTypeChange: (value: TransactionFilterType) => void;
  onCategoryChange: (value: string) => void;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onSortChange: (value: SortOption) => void;
  onReset: () => void;
}

const TYPE_OPTIONS: ReadonlyArray<{ value: TransactionFilterType; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expense' },
];

export function FilterControls({
  search,
  maxQueryLength,
  searchWasTruncated,
  searchHadControlChars,
  typeFilter,
  category,
  categories,
  fromDate,
  toDate,
  minDate,
  maxDate,
  sort,
  hasActiveFilters,
  onSearchChange,
  onTypeChange,
  onCategoryChange,
  onFromDateChange,
  onToDateChange,
  onSortChange,
  onReset,
}: FilterControlsProps) {
  return (
    <div className="space-y-3 border-b border-slate-200 pb-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 lg:max-w-md">
          <label htmlFor="ledger-search" className="sr-only">
            Search transactions
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="ledger-search"
            type="text"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search merchant, category, account, or TX ID"
            autoComplete="off"
            spellCheck={false}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-16 text-sm text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-400 focus:border-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700/20"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-slate-400 tabular-nums">
            {Math.min(search.length, maxQueryLength)}/{maxQueryLength}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Filter by transaction type"
            className="inline-flex rounded-lg bg-slate-100 p-1"
          >
            {TYPE_OPTIONS.map((option) => {
              const active = typeFilter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onTypeChange(option.value)}
                  aria-pressed={active}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reset filters
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Category
          <select
            value={category}
            onChange={(event) => onCategoryChange(event.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 transition-colors hover:border-slate-400 focus:border-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700/20"
          >
            <option value="All">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          From date
          <input
            type="date"
            value={fromDate}
            min={minDate}
            max={toDate || maxDate}
            onChange={(event) => onFromDateChange(event.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs font-normal text-slate-900 transition-colors hover:border-slate-400 focus:border-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700/20"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          To date
          <input
            type="date"
            value={toDate}
            min={fromDate || minDate}
            max={maxDate}
            onChange={(event) => onToDateChange(event.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs font-normal text-slate-900 transition-colors hover:border-slate-400 focus:border-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700/20"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Sort order
          <select
            value={sort}
            onChange={(event) => onSortChange(event.target.value as SortOption)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 transition-colors hover:border-slate-400 focus:border-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700/20"
          >
            <option value="date_desc">Newest first</option>
            <option value="date_asc">Oldest first</option>
            <option value="amount_desc">Highest amount</option>
            <option value="amount_asc">Lowest amount</option>
          </select>
        </label>
      </div>

      {searchWasTruncated || searchHadControlChars ? (
        <p role="status" className="text-xs text-amber-800">
          {searchHadControlChars
            ? 'Control characters were stripped from your search input.'
            : ''}
          {searchHadControlChars && searchWasTruncated ? ' ' : ''}
          {searchWasTruncated
            ? `Search query was clamped to ${maxQueryLength} characters.`
            : ''}
        </p>
      ) : null}
    </div>
  );
}
