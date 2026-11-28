import { apiRequest } from './api';
import type { AuthResponse, User, SystemHealth } from '../types';

export const authService = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const res = await apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem('access_token', res.access_token);
    return res;
  },

  async getMe(): Promise<User> {
    return apiRequest<User>('/auth/me');
  },

  logout(): void {
    localStorage.removeItem('access_token');
  },

  getToken(): string | null {
    return localStorage.getItem('access_token');
  },

  async checkHealth(): Promise<SystemHealth> {
    return apiRequest<SystemHealth>('/health');
  }
};
