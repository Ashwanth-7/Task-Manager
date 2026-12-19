import { apiRequest } from '../../api/client';
import type {
  CreateTaskRequest,
  PagedResponse,
  Task,
  TaskQuery,
  UpdateTaskRequest,
} from '../../api/types';

export function listTasks(query: TaskQuery = {}): Promise<PagedResponse<Task>> {
  const params = new URLSearchParams();
  if (query.status) {
    params.set('status', query.status);
  }
  if (query.q && query.q.trim()) {
    params.set('q', query.q.trim());
  }
  if (query.sort) {
    params.set('sort', query.sort);
  }
  if (query.page !== undefined) {
    params.set('page', String(query.page));
  }
  if (query.size !== undefined) {
    params.set('size', String(query.size));
  }
  const qs = params.toString();
  return apiRequest<PagedResponse<Task>>(`/api/tasks${qs ? `?${qs}` : ''}`, {
    method: 'GET',
  });
}

export function getTask(id: number): Promise<Task> {
  return apiRequest<Task>(`/api/tasks/${id}`, { method: 'GET' });
}

export function createTask(payload: CreateTaskRequest): Promise<Task> {
  return apiRequest<Task>('/api/tasks', {
    method: 'POST',
    body: payload,
  });
}

export function updateTask(id: number, payload: UpdateTaskRequest): Promise<Task> {
  return apiRequest<Task>(`/api/tasks/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteTask(id: number): Promise<void> {
  return apiRequest<void>(`/api/tasks/${id}`, {
    method: 'DELETE',
  });
}
