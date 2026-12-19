import { apiRequest } from '../../api/client';
import type { LoginRequest, RegisterRequest, UserResponse } from '../../api/types';

export function fetchCurrentUser(): Promise<UserResponse> {
  return apiRequest<UserResponse>('/api/auth/me', { method: 'GET' });
}

export function loginRequest(payload: LoginRequest): Promise<UserResponse> {
  return apiRequest<UserResponse>('/api/auth/login', {
    method: 'POST',
    body: payload,
    skipAuthRefresh: true,
  });
}

export function registerRequest(payload: RegisterRequest): Promise<UserResponse> {
  return apiRequest<UserResponse>('/api/auth/register', {
    method: 'POST',
    body: payload,
    skipAuthRefresh: true,
  });
}

export function logoutRequest(): Promise<void> {
  return apiRequest<void>('/api/auth/logout', {
    method: 'POST',
    skipAuthRefresh: true,
  });
}
