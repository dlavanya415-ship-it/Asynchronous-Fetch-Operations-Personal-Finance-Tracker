import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import type { LedgerQueryResult } from '../types/finance';
import { formatCount, formatCurrency, formatMs, formatShortDate } from '../utils/format';

interface LedgerTableProps {
  result: LedgerQueryResult;
  pageSize: number;
  queryBudgetMs: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
  onResetFilters: () => void;
}

const PAGE_SIZE_OPTIONS = [15, 25, 50, 100] as const;

export function LedgerTable({
  result,
  pageSize,
  queryBudgetMs,
  onPageChange,
  onPageSizeChange,
  onResetFilters,
}: LedgerTableProps) {
  const { items, totalCount, page, totalPages, queryMs, withinBudget } = result;
  const startRow = totalCount === 0 ? 0 : (page - 1) * result.pageSize + 1;
  const endRow = Math.min(totalCount, page * result.pageSize);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <p className="tabular-nums">
          {totalCount === 0
            ? 'No matching transactions'
            : `Showing ${formatCount(startRow)}–${formatCount(endRow)} of ${formatCount(totalCount)} transactions`}
        </p>
        <p className="font-mono tabular-nums">
          Query time: {formatMs(queryMs)} (budget {queryBudgetMs} ms ·{' '}
          <span className={withinBudget ? 'text-emerald-700' : 'text-amber-700'}>
            {withinBudget ? 'within budget' : 'over budget'}
          </span>
          )
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center">
          <h3 className="text-sm font-semibold text-slate-900">No transactions match these filters</h3>
          <p className="mt-1 text-sm text-slate-600">
            Broaden your search term, date range, or category selection to view ledger entries.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th scope="col" className="py-3 pr-4 whitespace-nowrap">
                  Date
                </th>
                <th scope="col" className="py-3 pr-4 whitespace-nowrap">
                  Transaction
                </th>
                <th scope="col" className="py-3 pr-4 whitespace-nowrap">
                  Category
                </th>
                <th scope="col" className="py-3 pr-4 whitespace-nowrap">
                  Account
                </th>
                <th scope="col" className="py-3 pr-4 whitespace-nowrap">
                  Type
                </th>
                <th scope="col" className="py-3 pl-4 text-right whitespace-nowrap">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((tx) => {
                const isIncome = tx.type === 'income';
                return (
                  <tr key={tx.id} className="transition-colors hover:bg-slate-50/80">
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatShortDate(tx.date)}
                    </td>
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-slate-900">{tx.merchant}</div>
                      <div className="text-xs text-slate-500">
                        <span className="font-mono tabular-nums">{tx.id}</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{tx.note}</span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-700 whitespace-nowrap">
                      {tx.category}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-600 whitespace-nowrap">
                      {tx.account}
                    </td>
                    <td
                      className={`py-2.5 pr-4 text-xs font-medium whitespace-nowrap ${
                        isIncome ? 'text-emerald-700' : 'text-slate-700'
                      }`}
                    >
                      {isIncome ? 'Income' : 'Expense'}
                    </td>
                    <td
                      className={`py-2.5 pl-4 text-right font-mono text-sm font-medium tabular-nums whitespace-nowrap ${
                        isIncome ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {isIncome ? '+' : '−'}
                      {formatCurrency(tx.amount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <label className="inline-flex items-center gap-2 text-xs text-slate-600">
          Rows per page
          <select
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="h-8 rounded-md border border-slate-300 bg-white px-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700/20"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
            {!PAGE_SIZE_OPTIONS.includes(pageSize as (typeof PAGE_SIZE_OPTIONS)[number]) ? (
              <option value={pageSize}>{pageSize}</option>
            ) : null}
          </select>
        </label>

        <nav aria-label="Pagination" className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPageChange(1)}
            disabled={page <= 1}
            aria-label="First page"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <ChevronsLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            aria-label="Previous page"
            className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Previous
          </button>
          <span className="px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
            Page {formatCount(page)} of {formatCount(totalPages)}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
            aria-label="Next page"
            className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onPageChange(totalPages)}
            disabled={page >= totalPages}
            aria-label="Last page"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <ChevronsRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </nav>
      </div>
    </div>
  );
}
