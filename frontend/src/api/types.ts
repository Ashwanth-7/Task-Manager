export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';

export interface UserResponse {
  id: number;
  email: string;
  displayName: string | null;
  createdAt: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  displayName?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface Task {
  id: number;
  title: string;
  description: string | null;
  status: TaskStatus;
  dueDate: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTaskRequest {
  title: string;
  description?: string | null;
  status?: TaskStatus;
  dueDate?: string | null;
}

export interface UpdateTaskRequest {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  dueDate?: string | null;
  version: number;
}

export interface PagedResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export type TaskSort =
  | 'createdAt,desc'
  | 'createdAt,asc'
  | 'dueDate,asc'
  | 'dueDate,desc'
  | 'title,asc';

export interface TaskQuery {
  status?: TaskStatus | '';
  q?: string;
  sort?: TaskSort;
  page?: number;
  size?: number;
}

export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  errors?: Record<string, string>;
}
