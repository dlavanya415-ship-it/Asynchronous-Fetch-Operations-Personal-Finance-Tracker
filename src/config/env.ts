export interface AppConfig {
  appEnv: string;
  datasetSize: number;
  pageSize: number;
  maxQueryLength: number;
  fetchTimeoutMs: number;
  fetchMaxRetries: number;
  fetchBaseBackoffMs: number;
  weatherApiUrl: string;
  fxApiUrl: string;
  allowedApiHosts: readonly string[];
  seedBudgetMs: number;
  queryBudgetMs: number;
}

export const DEFAULT_CONFIG: AppConfig = {
  appEnv: 'development',
  datasetSize: 70000,
  pageSize: 25,
  maxQueryLength: 64,
  fetchTimeoutMs: 2500,
  fetchMaxRetries: 2,
  fetchBaseBackoffMs: 250,
  weatherApiUrl:
    'https://api.open-meteo.com/v1/forecast?latitude=37.7749&longitude=-122.4194&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&timezone=auto',
  fxApiUrl: 'https://api.frankfurter.app/latest?from=USD&to=EUR,GBP,JPY,CAD',
  allowedApiHosts: ['api.open-meteo.com', 'api.frankfurter.app'],
  seedBudgetMs: 1500,
  queryBudgetMs: 150,
};

function parseClampedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (!raw || raw.trim() === '') {
    return fallback;
  }
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, parsed));
}

function parseHostList(raw: string | undefined, fallback: readonly string[]): readonly string[] {
  if (!raw || raw.trim() === '') {
    return fallback;
  }
  const hosts = raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => /^[a-z0-9.-]+$/.test(entry) && entry.includes('.'));
  return hosts.length > 0 ? Array.from(new Set(hosts)) : fallback;
}

export function isAllowedHttpsUrl(rawUrl: string, allowedHosts: readonly string[]): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      return false;
    }
    if (parsed.username !== '' || parsed.password !== '') {
      return false;
    }
    const hostname = parsed.hostname.toLowerCase();
    return allowedHosts.includes(hostname);
  } catch {
    return false;
  }
}

function parseValidatedUrl(
  raw: string | undefined,
  fallback: string,
  allowedHosts: readonly string[]
): string {
  const candidate = raw?.trim();
  if (candidate && isAllowedHttpsUrl(candidate, allowedHosts)) {
    return candidate;
  }
  return fallback;
}

export function parseEnvConfig(rawEnv: Record<string, string | undefined>): AppConfig {
  const allowedApiHosts = parseHostList(
    rawEnv.VITE_ALLOWED_API_HOSTS,
    DEFAULT_CONFIG.allowedApiHosts
  );

  return {
    appEnv: rawEnv.VITE_APP_ENV?.trim() || DEFAULT_CONFIG.appEnv,
    datasetSize: parseClampedInt(rawEnv.VITE_DATASET_SIZE, DEFAULT_CONFIG.datasetSize, 100, 250000),
    pageSize: parseClampedInt(rawEnv.VITE_PAGE_SIZE, DEFAULT_CONFIG.pageSize, 5, 200),
    maxQueryLength: parseClampedInt(
      rawEnv.VITE_MAX_QUERY_LENGTH,
      DEFAULT_CONFIG.maxQueryLength,
      8,
      256
    ),
    fetchTimeoutMs: parseClampedInt(
      rawEnv.VITE_FETCH_TIMEOUT_MS,
      DEFAULT_CONFIG.fetchTimeoutMs,
      100,
      30000
    ),
    fetchMaxRetries: parseClampedInt(rawEnv.VITE_FETCH_MAX_RETRIES, DEFAULT_CONFIG.fetchMaxRetries, 0, 5),
    fetchBaseBackoffMs: parseClampedInt(
      rawEnv.VITE_FETCH_BASE_BACKOFF_MS,
      DEFAULT_CONFIG.fetchBaseBackoffMs,
      0,
      5000
    ),
    weatherApiUrl: parseValidatedUrl(
      rawEnv.VITE_WEATHER_API_URL,
      DEFAULT_CONFIG.weatherApiUrl,
      allowedApiHosts
    ),
    fxApiUrl: parseValidatedUrl(rawEnv.VITE_FX_API_URL, DEFAULT_CONFIG.fxApiUrl, allowedApiHosts),
    allowedApiHosts,
    seedBudgetMs: parseClampedInt(rawEnv.VITE_SEED_BUDGET_MS, DEFAULT_CONFIG.seedBudgetMs, 50, 10000),
    queryBudgetMs: parseClampedInt(rawEnv.VITE_QUERY_BUDGET_MS, DEFAULT_CONFIG.queryBudgetMs, 10, 5000),
  };
}

function readViteEnv(): Record<string, string | undefined> {
  const metaEnv = import.meta.env ?? ({} as ImportMetaEnv);
  return {
    VITE_APP_ENV: metaEnv.VITE_APP_ENV,
    VITE_DATASET_SIZE: metaEnv.VITE_DATASET_SIZE,
    VITE_PAGE_SIZE: metaEnv.VITE_PAGE_SIZE,
    VITE_MAX_QUERY_LENGTH: metaEnv.VITE_MAX_QUERY_LENGTH,
    VITE_FETCH_TIMEOUT_MS: metaEnv.VITE_FETCH_TIMEOUT_MS,
    VITE_FETCH_MAX_RETRIES: metaEnv.VITE_FETCH_MAX_RETRIES,
    VITE_FETCH_BASE_BACKOFF_MS: metaEnv.VITE_FETCH_BASE_BACKOFF_MS,
    VITE_WEATHER_API_URL: metaEnv.VITE_WEATHER_API_URL,
    VITE_FX_API_URL: metaEnv.VITE_FX_API_URL,
    VITE_ALLOWED_API_HOSTS: metaEnv.VITE_ALLOWED_API_HOSTS,
    VITE_SEED_BUDGET_MS: metaEnv.VITE_SEED_BUDGET_MS,
    VITE_QUERY_BUDGET_MS: metaEnv.VITE_QUERY_BUDGET_MS,
  };
}

export const APP_CONFIG: AppConfig = Object.freeze(parseEnvConfig(readViteEnv()));
