import { RefreshCw } from 'lucide-react';
import type { ContextCardItem, ExternalContextResult } from '../types/finance';
import { formatClockTime, formatMs } from '../utils/format';

interface ExternalContextListProps {
  data: ExternalContextResult | null;
  loading: boolean;
  simulateOutage: boolean;
  onRefresh: () => void;
  onToggleSimulateOutage: () => void;
}

function ContextCardSkeleton({ title }: { title: string }) {
  return (
    <article
      aria-busy="true"
      aria-label={`Loading ${title}`}
      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6"
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
            <div className="h-3 w-48 animate-pulse rounded bg-slate-100" />
          </div>
          <div className="h-4 w-16 animate-pulse rounded bg-slate-100" />
        </div>
        <div className="space-y-2 pt-2">
          <div className="h-8 w-36 animate-pulse rounded bg-slate-200" />
          <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
        </div>
      </div>
      <div className="mt-6 border-t border-slate-100 pt-4">
        <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
      </div>
    </article>
  );
}

function ContextCard({ card }: { card: ContextCardItem }) {
  const isFallback = card.source === 'fallback';
  const sourceLabel = isFallback ? 'Fallback snapshot' : 'Live data';
  const sourceColor = isFallback ? 'text-amber-700' : 'text-emerald-700';

  return (
    <article className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 transition-colors hover:border-slate-300">
      <div>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-900">{card.title}</h3>
            <p className="mt-0.5 truncate text-xs text-slate-500">{card.subtitle}</p>
          </div>
          <span className={`text-xs font-semibold whitespace-nowrap shrink-0 ${sourceColor}`}>
            {sourceLabel}
          </span>
        </div>

        <div className="mt-5 flex items-baseline gap-3">
          <p className="font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums sm:text-3xl">
            {card.headlineValue}
          </p>
          <span className="text-xs text-slate-500">{card.headlineLabel}</span>
        </div>

        <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
          {card.metrics.map((metric) => (
            <div key={metric.label} className="flex items-baseline gap-1.5 text-sm">
              <dt className="text-xs text-slate-500">{metric.label}</dt>
              <dd className="font-mono text-sm font-medium text-slate-800 tabular-nums">
                {metric.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-slate-100 pt-3.5 text-xs text-slate-500">
        <span>{card.statusNote}</span>
        <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
          {card.endpointHost} · {formatMs(card.latencyMs)} · {card.attempts}{' '}
          {card.attempts === 1 ? 'attempt' : 'attempts'}
        </span>
      </div>
    </article>
  );
}

export function ExternalContextList({
  data,
  loading,
  simulateOutage,
  onRefresh,
  onToggleSimulateOutage,
}: ExternalContextListProps) {
  return (
    <section id="external-context" aria-labelledby="external-context-heading" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="external-context-heading" className="text-lg font-semibold text-slate-900">
            External Context
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Live HTTPS feeds with timeout guards, bounded retries, schema validation, and
            deterministic fallbacks.
            {data ? (
              <span className="ml-2 text-xs text-slate-500">
                Updated {formatClockTime(data.updatedAt)} · {data.liveCount} live,{' '}
                {data.fallbackCount} fallback
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleSimulateOutage}
            aria-pressed={simulateOutage}
            className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0 ${
              simulateOutage
                ? 'border-amber-600 bg-amber-50 text-amber-900 hover:bg-amber-100'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {simulateOutage ? 'Restore live fetch' : 'Simulate outage'}
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {loading ? 'Refreshing' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {loading && !data ? (
          <>
            <ContextCardSkeleton title="Regional Weather" />
            <ContextCardSkeleton title="Foreign Exchange" />
          </>
        ) : (
          (data?.cards ?? []).map((card) => <ContextCard key={card.id} card={card} />)
        )}
      </div>
    </section>
  );
}
