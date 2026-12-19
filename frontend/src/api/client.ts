import type { ProblemDetail } from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly problem: ProblemDetail;

  constructor(status: number, problem: ProblemDetail) {
    super(problem.detail || problem.title || `Request failed (${status})`);
    this.name = 'ApiError';
    this.status = status;
    this.problem = problem;
  }

  get fieldErrors(): Record<string, string> {
    return this.problem.errors ?? {};
  }
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const NO_REFRESH_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/refresh',
  '/api/auth/logout',
]);

let inFlightRefresh: Promise<boolean> | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

export function readCookie(name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  if (!match || match[1] === undefined) {
    return null;
  }
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

function buildHeaders(method: string, customHeaders?: HeadersInit): Headers {
  const headers = new Headers(customHeaders);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (MUTATING_METHODS.has(method.toUpperCase())) {
    const csrfToken = readCookie('XSRF-TOKEN');
    if (csrfToken && !headers.has('X-XSRF-TOKEN')) {
      headers.set('X-XSRF-TOKEN', csrfToken);
    }
  }
  return headers;
}

async function parseProblemDetail(response: Response): Promise<ProblemDetail> {
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('json')) {
    try {
      const body = (await response.json()) as Partial<ProblemDetail>;
      return {
        type: body.type,
        title: body.title ?? response.statusText,
        status: body.status ?? response.status,
        detail: body.detail,
        instance: body.instance,
        errors: body.errors,
      };
    } catch {
      // Fall through to generic ProblemDetail below.
    }
  }
  return {
    title: response.statusText || 'Request failed',
    status: response.status,
    detail: response.status >= 500
      ? 'Something went wrong on the server. Please try again.'
      : undefined,
  };
}

async function attemptRefresh(): Promise<boolean> {
  if (!inFlightRefresh) {
    inFlightRefresh = (async () => {
      try {
        const res = await fetch('/api/auth/refresh', {
          method: 'POST',
          credentials: 'same-origin',
          headers: buildHeaders('POST'),
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        inFlightRefresh = null;
      }
    })();
  }
  return inFlightRefresh;
}

export interface RequestOptions extends Omit<RequestInit, 'body' | 'credentials'> {
  body?: unknown;
  skipAuthRefresh?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = buildHeaders(method, options.headers);

  let serializedBody: BodyInit | undefined;
  if (options.body !== undefined) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    serializedBody = JSON.stringify(options.body);
  }

  const execute = (): Promise<Response> =>
    fetch(path, {
      ...options,
      method,
      headers,
      body: serializedBody,
      credentials: 'same-origin',
    });

  let response = await execute();

  const shouldTryRefresh =
    response.status === 401 &&
    !options.skipAuthRefresh &&
    !NO_REFRESH_PATHS.has(path.split('?')[0] ?? path);

  if (shouldTryRefresh) {
    const refreshed = await attemptRefresh();
    if (refreshed) {
      response = await execute();
    } else {
      onUnauthorizedHandler?.();
    }
  }

  if (!response.ok) {
    const problem = await parseProblemDetail(response);
    throw new ApiError(response.status, problem);
  }

  if (response.status === 204 || response.headers.get('content-length') === '0') {
    return undefined as T;
  }

  const text = await response.text();
  if (!text) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

/** Test-only helper to clear any shared refresh state. */
export function __resetClientState(): void {
  inFlightRefresh = null;
  onUnauthorizedHandler = null;
}
