import { APP_CONFIG, type AppConfig, isAllowedHttpsUrl } from '../config/env';
import type {
  ContextCardItem,
  ContextErrorCode,
  ExternalContextResult,
} from '../types/finance';

export interface WeatherPayload {
  temperatureC: number;
  humidityPercent: number;
  windKph: number;
  weatherCode: number;
}

export interface FxPayload {
  base: string;
  date: string;
  rates: {
    EUR: number;
    GBP: number;
    JPY: number;
    CAD: number;
  };
}

export interface ResilienceOptions {
  timeoutMs: number;
  maxRetries: number;
  baseBackoffMs: number;
  allowedHosts: readonly string[];
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number, signal?: AbortSignal) => Promise<void>;
  signal?: AbortSignal;
  jitterRatio?: number;
}

export interface FetchResult<T> {
  ok: boolean;
  data?: T;
  errorCode?: ContextErrorCode;
  safeMessage?: string;
  attempts: number;
  latencyMs: number;
}

export class SafeFetchError extends Error {
  readonly code: ContextErrorCode;
  readonly retryable: boolean;

  constructor(code: ContextErrorCode, safeMessage: string, retryable: boolean) {
    super(safeMessage);
    this.name = 'SafeFetchError';
    this.code = code;
    this.retryable = retryable;
  }
}

const DEFAULT_FX_FALLBACK = {
  base: 'USD',
  date: '2026-12-28',
  rates: {
    EUR: 0.9214,
    GBP: 0.7862,
    JPY: 152.45,
    CAD: 1.3891,
  },
} as const;

const DEFAULT_WEATHER_FALLBACK = {
  temperatureC: 15.8,
  humidityPercent: 64,
  windKph: 14.2,
  weatherCode: 2,
} as const;

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new SafeFetchError('timeout', 'Request cancelled.', false));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new SafeFetchError('timeout', 'Request cancelled.', false));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function describeWeatherCode(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code === 1 || code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Foggy';
  if (code >= 51 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Variable conditions';
}

function extractSafeHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname;
  } catch {
    return 'untrusted-endpoint';
  }
}

export function computeBackoffDelay(
  attemptIndex: number,
  baseBackoffMs: number,
  jitterRatio = 0.2
): number {
  if (baseBackoffMs <= 0) {
    return 0;
  }
  const exponential = Math.min(4000, baseBackoffMs * Math.pow(2, attemptIndex));
  const boundedJitter = Math.max(0, Math.min(0.5, jitterRatio));
  const jitterMultiplier = 1 + (Math.random() * 2 - 1) * boundedJitter;
  return Math.round(exponential * jitterMultiplier);
}

export function validateWeatherPayload(data: unknown): WeatherPayload | null {
  if (!isPlainObject(data)) {
    return null;
  }
  const current = data.current;
  if (!isPlainObject(current)) {
    return null;
  }
  const temperatureC = current.temperature_2m;
  const humidityPercent = current.relative_humidity_2m;
  const windKph = current.wind_speed_10m;
  const weatherCode = current.weather_code;

  if (
    !isFiniteNumber(temperatureC) ||
    temperatureC < -90 ||
    temperatureC > 65 ||
    !isFiniteNumber(humidityPercent) ||
    humidityPercent < 0 ||
    humidityPercent > 100 ||
    !isFiniteNumber(windKph) ||
    windKph < 0 ||
    windKph > 450 ||
    !isFiniteNumber(weatherCode)
  ) {
    return null;
  }

  return {
    temperatureC,
    humidityPercent,
    windKph,
    weatherCode: Math.trunc(weatherCode),
  };
}

export function validateFxPayload(data: unknown): FxPayload | null {
  if (!isPlainObject(data)) {
    return null;
  }
  const base = data.base;
  const date = data.date;
  const rates = data.rates;

  if (typeof base !== 'string' || !/^[A-Z]{3}$/.test(base)) {
    return null;
  }
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return null;
  }
  if (!isPlainObject(rates)) {
    return null;
  }

  const eur = rates.EUR;
  const gbp = rates.GBP;
  const jpy = rates.JPY;
  const cad = rates.CAD;

  if (
    !isFiniteNumber(eur) ||
    eur <= 0 ||
    !isFiniteNumber(gbp) ||
    gbp <= 0 ||
    !isFiniteNumber(jpy) ||
    jpy <= 0 ||
    !isFiniteNumber(cad) ||
    cad <= 0
  ) {
    return null;
  }

  return {
    base,
    date,
    rates: {
      EUR: eur,
      GBP: gbp,
      JPY: jpy,
      CAD: cad,
    },
  };
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status <= 599);
}

function buildSafeErrorMessage(code: ContextErrorCode): string {
  switch (code) {
    case 'timeout':
      return 'Endpoint timed out. Showing verified cached snapshot.';
    case 'network':
      return 'Network unavailable. Showing verified cached snapshot.';
    case 'http_error':
      return 'Upstream service returned an error. Showing verified cached snapshot.';
    case 'invalid_schema':
      return 'Response failed validation. Showing verified cached snapshot.';
    case 'disallowed_url':
      return 'Blocked non-allowlisted endpoint. Showing verified cached snapshot.';
    case 'simulated_outage':
      return 'Offline fallback preview active. Showing verified cached snapshot.';
  }
}

export async function fetchJsonWithResilience<T>(
  url: string,
  validator: (raw: unknown) => T | null,
  options: ResilienceOptions
): Promise<FetchResult<T>> {
  const startedAt = nowMs();

  if (!isAllowedHttpsUrl(url, options.allowedHosts)) {
    return {
      ok: false,
      errorCode: 'disallowed_url',
      safeMessage: buildSafeErrorMessage('disallowed_url'),
      attempts: 0,
      latencyMs: nowMs() - startedAt,
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const sleepImpl = options.sleepImpl ?? defaultSleep;
  const maxAttempts = Math.max(1, Math.floor(options.maxRetries) + 1);
  let lastErrorCode: ContextErrorCode = 'network';
  let attemptsMade = 0;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (options.signal?.aborted) {
      return {
        ok: false,
        errorCode: 'timeout',
        safeMessage: buildSafeErrorMessage('timeout'),
        attempts: attemptsMade,
        latencyMs: nowMs() - startedAt,
      };
    }

    attemptsMade = attempt + 1;
    const controller = new AbortController();
    let timedOut = false;

    const onExternalAbort = () => {
      controller.abort();
    };
    options.signal?.addEventListener('abort', onExternalAbort, { once: true });

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, options.timeoutMs);

    try {
      const response = await fetchImpl(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: controller.signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });

      if (!response.ok) {
        const retryable = isRetryableStatus(response.status);
        throw new SafeFetchError(
          'http_error',
          buildSafeErrorMessage('http_error'),
          retryable
        );
      }

      let parsed: unknown;
      try {
        parsed = await response.json();
      } catch {
        throw new SafeFetchError(
          'invalid_schema',
          buildSafeErrorMessage('invalid_schema'),
          false
        );
      }

      const validated = validator(parsed);
      if (!validated) {
        throw new SafeFetchError(
          'invalid_schema',
          buildSafeErrorMessage('invalid_schema'),
          false
        );
      }

      return {
        ok: true,
        data: validated,
        attempts: attemptsMade,
        latencyMs: nowMs() - startedAt,
      };
    } catch (error) {
      if (error instanceof SafeFetchError) {
        lastErrorCode = error.code;
        if (!error.retryable || attempt === maxAttempts - 1) {
          break;
        }
      } else if (
        timedOut ||
        (error instanceof Error && error.name === 'AbortError')
      ) {
        lastErrorCode = 'timeout';
        if (options.signal?.aborted || attempt === maxAttempts - 1) {
          break;
        }
      } else {
        lastErrorCode = 'network';
        if (attempt === maxAttempts - 1) {
          break;
        }
      }

      const waitMs = computeBackoffDelay(
        attempt,
        options.baseBackoffMs,
        options.jitterRatio
      );
      try {
        await sleepImpl(waitMs, options.signal);
      } catch {
        lastErrorCode = 'timeout';
        break;
      }
    } finally {
      clearTimeout(timeoutId);
      options.signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  return {
    ok: false,
    errorCode: lastErrorCode,
    safeMessage: buildSafeErrorMessage(lastErrorCode),
    attempts: attemptsMade,
    latencyMs: nowMs() - startedAt,
  };
}

export function buildWeatherCard(
  result: FetchResult<WeatherPayload>,
  endpointUrl: string,
  fetchedAt: string
): ContextCardItem {
  const endpointHost = extractSafeHost(endpointUrl);

  if (result.ok && result.data) {
    const payload = result.data;
    return {
      id: 'weather',
      title: 'Regional Weather',
      subtitle: 'San Francisco · Open-Meteo',
      source: 'live',
      headlineValue: `${payload.temperatureC.toFixed(1)}°C`,
      headlineLabel: describeWeatherCode(payload.weatherCode),
      metrics: [
        { label: 'Humidity', value: `${Math.round(payload.humidityPercent)}%` },
        { label: 'Wind', value: `${payload.windKph.toFixed(1)} km/h` },
      ],
      statusNote: 'Live verified reading',
      latencyMs: result.latencyMs,
      attempts: result.attempts,
      fetchedAt,
      endpointHost,
    };
  }

  return {
    id: 'weather',
    title: 'Regional Weather',
    subtitle: 'San Francisco · Cached baseline',
    source: 'fallback',
    headlineValue: `${DEFAULT_WEATHER_FALLBACK.temperatureC.toFixed(1)}°C`,
    headlineLabel: describeWeatherCode(DEFAULT_WEATHER_FALLBACK.weatherCode),
    metrics: [
      { label: 'Humidity', value: `${DEFAULT_WEATHER_FALLBACK.humidityPercent}%` },
      { label: 'Wind', value: `${DEFAULT_WEATHER_FALLBACK.windKph.toFixed(1)} km/h` },
    ],
    statusNote: result.safeMessage ?? buildSafeErrorMessage('network'),
    errorCode: result.errorCode ?? 'network',
    latencyMs: result.latencyMs,
    attempts: result.attempts,
    fetchedAt,
    endpointHost,
  };
}

export function buildFxCard(
  result: FetchResult<FxPayload>,
  endpointUrl: string,
  fetchedAt: string
): ContextCardItem {
  const endpointHost = extractSafeHost(endpointUrl);

  if (result.ok && result.data) {
    const payload = result.data;
    return {
      id: 'fx',
      title: 'Foreign Exchange',
      subtitle: `${payload.base} Reference · Frankfurter (${payload.date})`,
      source: 'live',
      headlineValue: `${payload.rates.EUR.toFixed(4)} EUR`,
      headlineLabel: 'Per 1.00 USD',
      metrics: [
        { label: 'GBP', value: payload.rates.GBP.toFixed(4) },
        { label: 'JPY', value: payload.rates.JPY.toFixed(2) },
        { label: 'CAD', value: payload.rates.CAD.toFixed(4) },
      ],
      statusNote: 'Live reference rates',
      latencyMs: result.latencyMs,
      attempts: result.attempts,
      fetchedAt,
      endpointHost,
    };
  }

  return {
    id: 'fx',
    title: 'Foreign Exchange',
    subtitle: `${DEFAULT_FX_FALLBACK.base} Reference · Cached baseline (${DEFAULT_FX_FALLBACK.date})`,
    source: 'fallback',
    headlineValue: `${DEFAULT_FX_FALLBACK.rates.EUR.toFixed(4)} EUR`,
    headlineLabel: 'Per 1.00 USD',
    metrics: [
      { label: 'GBP', value: DEFAULT_FX_FALLBACK.rates.GBP.toFixed(4) },
      { label: 'JPY', value: DEFAULT_FX_FALLBACK.rates.JPY.toFixed(2) },
      { label: 'CAD', value: DEFAULT_FX_FALLBACK.rates.CAD.toFixed(4) },
    ],
    statusNote: result.safeMessage ?? buildSafeErrorMessage('network'),
    errorCode: result.errorCode ?? 'network',
    latencyMs: result.latencyMs,
    attempts: result.attempts,
    fetchedAt,
    endpointHost,
  };
}

export interface LoadExternalContextOptions {
  config?: AppConfig;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number, signal?: AbortSignal) => Promise<void>;
  signal?: AbortSignal;
  simulateOutage?: boolean;
  jitterRatio?: number;
}

export async function loadExternalContext(
  options: LoadExternalContextOptions = {}
): Promise<ExternalContextResult> {
  const startedAt = nowMs();
  const config = options.config ?? APP_CONFIG;
  const fetchedAt = new Date().toISOString();

  if (options.simulateOutage) {
    const cards: ContextCardItem[] = [
      buildWeatherCard(
        {
          ok: false,
          errorCode: 'simulated_outage',
          safeMessage: buildSafeErrorMessage('simulated_outage'),
          attempts: 0,
          latencyMs: 0,
        },
        config.weatherApiUrl,
        fetchedAt
      ),
      buildFxCard(
        {
          ok: false,
          errorCode: 'simulated_outage',
          safeMessage: buildSafeErrorMessage('simulated_outage'),
          attempts: 0,
          latencyMs: 0,
        },
        config.fxApiUrl,
        fetchedAt
      ),
    ];

    return {
      cards,
      totalLatencyMs: nowMs() - startedAt,
      liveCount: 0,
      fallbackCount: cards.length,
      updatedAt: fetchedAt,
    };
  }

  const resilience: ResilienceOptions = {
    timeoutMs: config.fetchTimeoutMs,
    maxRetries: config.fetchMaxRetries,
    baseBackoffMs: config.fetchBaseBackoffMs,
    allowedHosts: config.allowedApiHosts,
    fetchImpl: options.fetchImpl,
    sleepImpl: options.sleepImpl,
    signal: options.signal,
    jitterRatio: options.jitterRatio,
  };

  const [weatherSettled, fxSettled] = await Promise.allSettled([
    fetchJsonWithResilience(config.weatherApiUrl, validateWeatherPayload, resilience),
    fetchJsonWithResilience(config.fxApiUrl, validateFxPayload, resilience),
  ]);

  const weatherResult: FetchResult<WeatherPayload> =
    weatherSettled.status === 'fulfilled'
      ? weatherSettled.value
      : {
          ok: false,
          errorCode: 'network',
          safeMessage: buildSafeErrorMessage('network'),
          attempts: 1,
          latencyMs: nowMs() - startedAt,
        };

  const fxResult: FetchResult<FxPayload> =
    fxSettled.status === 'fulfilled'
      ? fxSettled.value
      : {
          ok: false,
          errorCode: 'network',
          safeMessage: buildSafeErrorMessage('network'),
          attempts: 1,
          latencyMs: nowMs() - startedAt,
        };

  const cards: ContextCardItem[] = [
    buildWeatherCard(weatherResult, config.weatherApiUrl, fetchedAt),
    buildFxCard(fxResult, config.fxApiUrl, fetchedAt),
  ];

  const liveCount = cards.filter((card) => card.source === 'live').length;

  return {
    cards,
    totalLatencyMs: nowMs() - startedAt,
    liveCount,
    fallbackCount: cards.length - liveCount,
    updatedAt: fetchedAt,
  };
}
