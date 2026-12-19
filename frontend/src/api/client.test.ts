import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  __resetClientState,
  apiRequest,
  setUnauthorizedHandler,
} from './client';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('apiRequest', () => {
  beforeEach(() => {
    __resetClientState();
    vi.restoreAllMocks();
    document.cookie = 'XSRF-TOKEN=; Max-Age=0; path=/';
  });

  it('sends same-origin credentials and attaches X-XSRF-TOKEN on mutating methods', async () => {
    document.cookie = 'XSRF-TOKEN=csrf-123; path=/';
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    await apiRequest('/api/tasks', {
      method: 'POST',
      body: { title: 'Test' },
    });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/tasks');
    expect(init?.credentials).toBe('same-origin');
    const headers = init?.headers as Headers;
    expect(headers.get('X-XSRF-TOKEN')).toBe('csrf-123');
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it('does not attach X-XSRF-TOKEN on GET requests', async () => {
    document.cookie = 'XSRF-TOKEN=csrf-123; path=/';
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse([]));

    await apiRequest('/api/tasks', { method: 'GET' });

    const [, init] = fetchMock.mock.calls[0]!;
    const headers = init?.headers as Headers;
    expect(headers.get('X-XSRF-TOKEN')).toBeNull();
  });

  it('performs one silent refresh on 401 and retries the original request', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ title: 'Unauthorized' }, 401))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse({ id: 1, title: 'After refresh' }, 200));

    const result = await apiRequest<{ id: number; title: string }>('/api/tasks/1');

    expect(result).toEqual({ id: 1, title: 'After refresh' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/auth/refresh');
  });

  it('coalesces concurrent 401 responses into a single refresh request', async () => {
    let refreshCalls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/auth/refresh') {
        refreshCalls += 1;
        await Promise.resolve();
        return new Response(null, { status: 204 });
      }
      const alreadyRefreshed = refreshCalls > 0;
      if (!alreadyRefreshed) {
        return jsonResponse({ title: 'Unauthorized' }, 401);
      }
      return jsonResponse({ url }, 200);
    });

    const [first, second] = await Promise.all([
      apiRequest<{ url: string }>('/api/tasks?page=0'),
      apiRequest<{ url: string }>('/api/auth/me'),
    ]);

    expect(refreshCalls).toBe(1);
    expect(first.url).toBe('/api/tasks?page=0');
    expect(second.url).toBe('/api/auth/me');
  });

  it('invokes unauthorized handler when silent refresh fails', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ title: 'Unauthorized' }, 401))
      .mockResolvedValueOnce(jsonResponse({ title: 'Refresh expired' }, 401));

    await expect(apiRequest('/api/tasks')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not attempt refresh for login failures', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse(
          { title: 'Unauthorized', detail: 'Invalid email or password.' },
          401,
        ),
      );

    await expect(
      apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email: 'a@b.com', password: 'wrong' },
      }),
    ).rejects.toMatchObject({ status: 401 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('parses RFC 9457 ProblemDetail with field errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(
        {
          type: 'https://example.com/validation-error',
          title: 'Validation Failed',
          status: 400,
          detail: 'One or more fields are invalid.',
          errors: { title: 'Title must not be blank' },
        },
        400,
      ),
    );

    try {
      await apiRequest('/api/tasks', { method: 'POST', body: { title: '' } });
      expect.unreachable('Expected ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.status).toBe(400);
      expect(apiErr.message).toBe('One or more fields are invalid.');
      expect(apiErr.fieldErrors).toEqual({ title: 'Title must not be blank' });
    }
  });
});
