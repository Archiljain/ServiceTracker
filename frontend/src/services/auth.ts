import { apiRequest } from './api';
import type { AuthResponse, User, SystemHealth } from '../types';

/**
 * Authentication Service
 * 
 * Manages login, retrieval of active user profile via /auth/me,
 * token persistence in localStorage, and logout.
 * 
 * Security Notice:
 * - Tokens are stored in localStorage to preserve session across page reloads.
 * - LocalStorage is accessible to JavaScript running within the same origin,
 *   which introduces theoretical exposure in the event of an XSS vulnerability.
 * - To mitigate this, application data rendering utilizes React JSX automatic escaping,
 *   strictly disallowing unescaped HTML injection.
 * - A future enhancement may transition to HttpOnly, SameSite, Secure cookies once
 *   the backend implements CSRF token exchange and cookie-based session verification.
 */
export const authService = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const res = await apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
    localStorage.setItem('access_token', res.access_token);
    return res;
  },

  async getMe(): Promise<User> {
    return apiRequest<User>('/auth/me');
  },

  logout(): void {
    localStorage.removeItem('access_token');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('auth:logout'));
    }
  },

  getToken(): string | null {
    return localStorage.getItem('access_token');
  },

  async checkHealth(): Promise<SystemHealth> {
    return apiRequest<SystemHealth>('/health');
  }
};
