import type { LedgerSummary } from '../types/finance';
import { formatCount, formatCurrencyWhole } from '../utils/format';

interface KpiCardsProps {
  summary: LedgerSummary;
  totalDatasetSize: number;
}

export function KpiCards({ summary, totalDatasetSize }: KpiCardsProps) {
  const isPositiveNet = summary.netBalance >= 0;

  return (
    <section aria-label="Financial summary metrics" className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Income</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-emerald-700 tabular-nums">
            {formatCurrencyWhole(summary.totalIncome)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Aggregated inflows for active filters</p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Expenses</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-rose-700 tabular-nums">
            {formatCurrencyWhole(summary.totalExpense)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Aggregated outflows for active filters</p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Net Cash Flow</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
              isPositiveNet ? 'text-slate-900' : 'text-rose-700'
            }`}
          >
            {isPositiveNet ? '' : '−'}
            {formatCurrencyWhole(Math.abs(summary.netBalance))}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {isPositiveNet ? 'Surplus' : 'Deficit'} ·{' '}
            {summary.totalIncome > 0
              ? `${summary.savingsRate.toFixed(1)}% of income`
              : 'No income in range'}
          </p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Matched Transactions</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatCount(summary.matchedCount)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Of {formatCount(totalDatasetSize)} · Avg {formatCurrencyWhole(summary.averageTransaction)}
          </p>
        </article>
      </div>

      {summary.topExpenseCategories.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-xs font-semibold text-slate-900">Top Expense Categories</h3>
            <span className="text-xs text-slate-500">Share of filtered expenses</span>
          </div>
          <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {summary.topExpenseCategories.map((item) => (
              <div key={item.category} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-slate-700">{item.category}</span>
                  <span className="font-mono text-slate-500 tabular-nums shrink-0">
                    {item.sharePercent.toFixed(1)}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-slate-800 transition-transform duration-200"
                    style={{ width: `${Math.min(100, Math.max(2, item.sharePercent))}%` }}
                  />
                </div>
                <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {formatCurrencyWhole(item.total)} · {formatCount(item.count)} rows
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
