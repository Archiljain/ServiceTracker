export type UserRole = 'admin' | 'office' | 'technician';

export interface User {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
}

export interface SystemHealth {
  status: 'online' | 'degraded';
  service: string;
  environment: string;
  database: 'healthy' | 'unreachable' | 'unhealthy';
}
