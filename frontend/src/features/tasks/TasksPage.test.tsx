import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Task } from '../../api/types';
import { TasksPage } from './TasksPage';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 1,
    title: 'Write unit tests',
    description: 'Cover create, edit, delete, and conflicts',
    status: 'TODO',
    dueDate: '2026-12-31',
    version: 0,
    createdAt: '2026-12-19T00:00:00Z',
    updatedAt: '2026-12-19T00:00:00Z',
    ...overrides,
  };
}

describe('TasksPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows empty state when no tasks exist and allows creating a task', async () => {
    const user = userEvent.setup();
    const created = makeTask({ id: 2, title: 'Ship Phase 4' });
    let listCall = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.startsWith('/api/tasks') && (!init?.method || init.method === 'GET')) {
        listCall += 1;
        return jsonResponse({
          content: listCall === 1 ? [] : [created],
          page: 0,
          size: 10,
          totalElements: listCall === 1 ? 0 : 1,
          totalPages: listCall === 1 ? 0 : 1,
        });
      }
      if (url === '/api/tasks' && init?.method === 'POST') {
        return jsonResponse(created, 201);
      }
      return jsonResponse({}, 404);
    });

    render(<TasksPage />);

    expect(await screen.findByText('No tasks yet')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /create task/i }));
    await user.type(screen.getByLabelText(/title/i), 'Ship Phase 4');
    await user.click(screen.getByRole('button', { name: /create task/i }));

    expect(await screen.findByText('Ship Phase 4')).toBeInTheDocument();
  });

  it('shows optimistic locking conflict message on 409 during edit', async () => {
    const user = userEvent.setup();
    const existing = makeTask();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.startsWith('/api/tasks') && (!init?.method || init.method === 'GET')) {
        return jsonResponse({
          content: [existing],
          page: 0,
          size: 10,
          totalElements: 1,
          totalPages: 1,
        });
      }
      if (url === `/api/tasks/${existing.id}` && init?.method === 'PATCH') {
        return jsonResponse(
          { title: 'Conflict', detail: 'Stale version' },
          409,
        );
      }
      return jsonResponse({}, 404);
    });

    render(<TasksPage />);
    expect(await screen.findByText(existing.title)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    const titleInput = screen.getByLabelText(/title/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'Updated title');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(
      await screen.findByText(/updated in another tab or session/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /reload latest task/i }),
    ).toBeInTheDocument();
  });

  it('deletes a task and refreshes the list', async () => {
    const user = userEvent.setup();
    const existing = makeTask();
    let deleted = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === `/api/tasks/${existing.id}` && init?.method === 'DELETE') {
        deleted = true;
        return new Response(null, { status: 204 });
      }
      if (url.startsWith('/api/tasks')) {
        return jsonResponse({
          content: deleted ? [] : [existing],
          page: 0,
          size: 10,
          totalElements: deleted ? 0 : 1,
          totalPages: deleted ? 0 : 1,
        });
      }
      return jsonResponse({}, 404);
    });

    render(<TasksPage />);
    expect(await screen.findByText(existing.title)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^delete$/i }));

    await waitFor(() => {
      expect(screen.getByText('No tasks yet')).toBeInTheDocument();
    });
  });

  it('shows error state with retry button when loading fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({ title: 'Service Unavailable', detail: 'Database offline.' }, 503),
    );

    render(<TasksPage />);

    expect(await screen.findByText('Database offline.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });
});
