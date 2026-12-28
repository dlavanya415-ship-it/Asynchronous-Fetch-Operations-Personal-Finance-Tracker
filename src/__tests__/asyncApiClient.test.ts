import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, isAllowedHttpsUrl, parseEnvConfig } from '../config/env';
import {
  computeBackoffDelay,
  fetchJsonWithResilience,
  loadExternalContext,
  validateFxPayload,
  validateWeatherPayload,
} from '../services/asyncApiClient';

const VALID_WEATHER_JSON = {
  current: {
    temperature_2m: 18.4,
    relative_humidity_2m: 58,
    wind_speed_10m: 11.2,
    weather_code: 1,
  },
};

const VALID_FX_JSON = {
  base: 'USD',
  date: '2026-12-28',
  rates: {
    EUR: 0.915,
    GBP: 0.782,
    JPY: 151.8,
    CAD: 1.385,
  },
};

describe('env config and HTTPS allowlist', () => {
  it('allows only HTTPS URLs matching the allowlist without embedded credentials', () => {
    const hosts = ['api.open-meteo.com', 'api.frankfurter.app'];

    expect(isAllowedHttpsUrl('https://api.open-meteo.com/v1/forecast', hosts)).toBe(true);
    expect(isAllowedHttpsUrl('http://api.open-meteo.com/v1/forecast', hosts)).toBe(false);
    expect(isAllowedHttpsUrl('https://evil.example.com/v1/forecast', hosts)).toBe(false);
    expect(isAllowedHttpsUrl('https://user:pass@api.open-meteo.com/v1/forecast', hosts)).toBe(
      false
    );
    expect(isAllowedHttpsUrl('not-a-url', hosts)).toBe(false);
  });

  it('clamps out-of-range environment variables and falls back on invalid URLs', () => {
    const parsed = parseEnvConfig({
      VITE_DATASET_SIZE: '9999999',
      VITE_PAGE_SIZE: '1',
      VITE_MAX_QUERY_LENGTH: '2',
      VITE_FETCH_MAX_RETRIES: '99',
      VITE_WEATHER_API_URL: 'http://insecure.example.com/weather',
    });

    expect(parsed.datasetSize).toBe(250000);
    expect(parsed.pageSize).toBe(5);
    expect(parsed.maxQueryLength).toBe(8);
    expect(parsed.fetchMaxRetries).toBe(5);
    expect(parsed.weatherApiUrl).toBe(DEFAULT_CONFIG.weatherApiUrl);
  });
});

describe('schema validation', () => {
  it('validates well-formed weather and FX payloads', () => {
    expect(validateWeatherPayload(VALID_WEATHER_JSON)).toEqual({
      temperatureC: 18.4,
      humidityPercent: 58,
      windKph: 11.2,
      weatherCode: 1,
    });
    expect(validateFxPayload(VALID_FX_JSON)).toEqual(VALID_FX_JSON);
  });

  it('rejects malformed or out-of-range payloads', () => {
    expect(validateWeatherPayload(null)).toBeNull();
    expect(
      validateWeatherPayload({
        current: {
          temperature_2m: 999,
          relative_humidity_2m: 50,
          wind_speed_10m: 5,
          weather_code: 1,
        },
      })
    ).toBeNull();

    expect(validateFxPayload({ base: 'usd', date: '2026-12-28', rates: {} })).toBeNull();
    expect(
      validateFxPayload({
        base: 'USD',
        date: 'bad-date',
        rates: { EUR: 1, GBP: 1, JPY: 1, CAD: 1 },
      })
    ).toBeNull();
    expect(
      validateFxPayload({
        base: 'USD',
        date: '2026-12-28',
        rates: { EUR: -0.9, GBP: 0.78, JPY: 150, CAD: 1.38 },
      })
    ).toBeNull();
  });
});

describe('fetchJsonWithResilience', () => {
  it('blocks disallowed URLs before issuing any network request', async () => {
    const fetchSpy = vi.fn<typeof fetch>();

    const result = await fetchJsonWithResilience(
      'https://untrusted.example.org/data',
      validateWeatherPayload,
      {
        timeoutMs: 500,
        maxRetries: 2,
        baseBackoffMs: 10,
        allowedHosts: DEFAULT_CONFIG.allowedApiHosts,
        fetchImpl: fetchSpy,
      }
    );

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe('disallowed_url');
    expect(result.attempts).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('retries transient 503 failures with bounded exponential backoff and succeeds', async () => {
    const sleepCalls: number[] = [];
    const fetchSpy = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('unavailable', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(VALID_WEATHER_JSON), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );

    const result = await fetchJsonWithResilience(
      DEFAULT_CONFIG.weatherApiUrl,
      validateWeatherPayload,
      {
        timeoutMs: 500,
        maxRetries: 2,
        baseBackoffMs: 100,
        jitterRatio: 0,
        allowedHosts: DEFAULT_CONFIG.allowedApiHosts,
        fetchImpl: fetchSpy,
        sleepImpl: async (ms) => {
          sleepCalls.push(ms);
        },
      }
    );

    expect(result.ok).toBe(true);
    expect(result.attempts).toBe(2);
    expect(sleepCalls).toEqual([100]);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('aborts hung requests via AbortController timeout and returns safe error code', async () => {
    const fetchSpy = vi.fn<typeof fetch>((_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        signal?.addEventListener('abort', () => {
          const abortError = new Error('The operation was aborted.');
          abortError.name = 'AbortError';
          reject(abortError);
        });
      });
    });

    const result = await fetchJsonWithResilience(
      DEFAULT_CONFIG.weatherApiUrl,
      validateWeatherPayload,
      {
        timeoutMs: 40,
        maxRetries: 1,
        baseBackoffMs: 1,
        allowedHosts: DEFAULT_CONFIG.allowedApiHosts,
        fetchImpl: fetchSpy,
        sleepImpl: async () => {},
      }
    );

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe('timeout');
    expect(result.attempts).toBe(2);
    expect(result.safeMessage).not.toMatch(/AbortError|stack|token|secret/i);
  });

  it('does not retry non-retryable 404 or invalid schema responses', async () => {
    const notFoundFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('not found', { status: 404 }));

    const r404 = await fetchJsonWithResilience(
      DEFAULT_CONFIG.fxApiUrl,
      validateFxPayload,
      {
        timeoutMs: 500,
        maxRetries: 3,
        baseBackoffMs: 10,
        allowedHosts: DEFAULT_CONFIG.allowedApiHosts,
        fetchImpl: notFoundFetch,
        sleepImpl: async () => {},
      }
    );
    expect(r404.ok).toBe(false);
    expect(r404.errorCode).toBe('http_error');
    expect(r404.attempts).toBe(1);

    const invalidSchemaFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ unexpected: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    const rSchema = await fetchJsonWithResilience(
      DEFAULT_CONFIG.fxApiUrl,
      validateFxPayload,
      {
        timeoutMs: 500,
        maxRetries: 3,
        baseBackoffMs: 10,
        allowedHosts: DEFAULT_CONFIG.allowedApiHosts,
        fetchImpl: invalidSchemaFetch,
        sleepImpl: async () => {},
      }
    );
    expect(rSchema.ok).toBe(false);
    expect(rSchema.errorCode).toBe('invalid_schema');
    expect(rSchema.attempts).toBe(1);
  });

  it('computes capped exponential backoff delays cleanly', () => {
    expect(computeBackoffDelay(0, 200, 0)).toBe(200);
    expect(computeBackoffDelay(1, 200, 0)).toBe(400);
    expect(computeBackoffDelay(2, 200, 0)).toBe(800);
    expect(computeBackoffDelay(10, 200, 0)).toBe(4000);
  });
});

describe('loadExternalContext fallback orchestration', () => {
  it('returns one live card and one deterministic fallback card on partial outage', async () => {
    const fetchSpy = vi.fn<typeof fetch>((input) => {
      const url = String(input);
      if (url.includes('open-meteo')) {
        return Promise.resolve(
          new Response(JSON.stringify(VALID_WEATHER_JSON), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        );
      }
      return Promise.reject(new TypeError('Failed to fetch'));
    });

    const result = await loadExternalContext({
      config: { ...DEFAULT_CONFIG, fetchMaxRetries: 1, fetchBaseBackoffMs: 0 },
      fetchImpl: fetchSpy,
      sleepImpl: async () => {},
    });

    expect(result.cards).toHaveLength(2);
    expect(result.liveCount).toBe(1);
    expect(result.fallbackCount).toBe(1);

    const weather = result.cards.find((c) => c.id === 'weather');
    const fx = result.cards.find((c) => c.id === 'fx');
    expect(weather?.source).toBe('live');
    expect(weather?.headlineValue).toBe('18.4°C');
    expect(fx?.source).toBe('fallback');
    expect(fx?.errorCode).toBe('network');
    expect(fx?.metrics.length).toBeGreaterThanOrEqual(3);
  });

  it('returns deterministic fallback snapshots when simulateOutage is enabled', async () => {
    const fetchSpy = vi.fn<typeof fetch>();
    const result = await loadExternalContext({
      simulateOutage: true,
      fetchImpl: fetchSpy,
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.liveCount).toBe(0);
    expect(result.fallbackCount).toBe(2);
    expect(result.cards.every((c) => c.errorCode === 'simulated_outage')).toBe(true);
  });
});
