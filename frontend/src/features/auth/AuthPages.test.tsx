import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetClientState } from '../../api/client';
import { AuthProvider } from '../../auth/AuthContext';
import { AppRoutes } from '../../routes';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderApp(initialRoute: string) {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('Auth routes and pages', () => {
  beforeEach(() => {
    __resetClientState();
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated users from protected route to login', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ title: 'Unauthorized' }, 401))
      .mockResolvedValueOnce(jsonResponse({ title: 'Unauthorized' }, 401));

    renderApp('/');

    expect(
      await screen.findByRole('heading', { name: /sign in to task manager/i }),
    ).toBeInTheDocument();
  });

  it('validates login fields and shows generic error on 401', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/auth/me' || url === '/api/auth/refresh') {
        return jsonResponse({ title: 'Unauthorized' }, 401);
      }
      if (url === '/api/auth/login') {
        return jsonResponse(
          { title: 'Unauthorized', detail: 'Invalid email or password.' },
          401,
        );
      }
      return jsonResponse({}, 404);
    });

    renderApp('/login');
    await screen.findByRole('heading', { name: /sign in to task manager/i });

    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(screen.getByText('Email is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/email/i), 'alex@example.com');
    await user.type(screen.getByLabelText(/password/i), 'wrong-password-123');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByText('Invalid email or password.')).toBeInTheDocument();
  });

  it('validates registration password policy and redirects to login on success', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/auth/me' || url === '/api/auth/refresh') {
        return jsonResponse({ title: 'Unauthorized' }, 401);
      }
      if (url === '/api/auth/register') {
        return jsonResponse(
          {
            id: 1,
            email: 'new@example.com',
            displayName: 'Alex',
            createdAt: '2026-12-19T00:00:00Z',
          },
          201,
        );
      }
      return jsonResponse({}, 404);
    });

    renderApp('/register');
    await screen.findByRole('heading', { name: /create your account/i });

    await user.type(screen.getByLabelText(/display name/i), 'Alex');
    await user.type(screen.getByLabelText(/^email/i), 'New@Example.com');
    await user.type(screen.getByLabelText(/^password/i), 'short');
    await user.type(screen.getByLabelText(/confirm password/i), 'different');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(
      screen.getByText('Password must be between 12 and 128 characters.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/^password/i));
    await user.clear(screen.getByLabelText(/confirm password/i));
    await user.type(screen.getByLabelText(/^password/i), 'a-strong-passphrase-123');
    await user.type(screen.getByLabelText(/confirm password/i), 'a-strong-passphrase-123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /sign in to task manager/i }),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByText(/account created\. sign in with your email and password\./i),
    ).toBeInTheDocument();
  });
});
