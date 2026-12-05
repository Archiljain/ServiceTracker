/**
 * ServiceTrack Centralized API Client
 * 
 * Configures base URL from Vite environment variables (VITE_API_URL / VITE_API_BASE_URL)
 * with graceful fallback to the standard development proxy path ('/api').
 * Injects stored JWT Bearer token into Authorization headers.
 * Centralizes error handling for HTTP 401 (Unauthorized) and HTTP 403 (Forbidden),
 * and catches network connection errors gracefully.
 */

const API_BASE = (
  import.meta.env.VITE_API_URL || 
  import.meta.env.VITE_API_BASE_URL || 
  '/api'
).replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  data: any;

  constructor(status: number, message: string, data?: any) {
    super(message);
    this.status = status;
    this.data = data;
    this.name = 'ApiError';
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem('access_token');
  
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
  }

  let url: string;
  if (endpoint.startsWith('http://') || endpoint.startsWith('https://')) {
    url = endpoint;
  } else if (endpoint.startsWith('/api/')) {
    // If endpoint already specifies the '/api/' prefix explicitly (e.g. '/api/v1/customers/')
    url = API_BASE.startsWith('http')
      ? `${API_BASE.replace(/\/api\/?$/, '')}${endpoint}`
      : endpoint;
  } else {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    url = `${API_BASE}${cleanEndpoint}`;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch (networkErr: any) {
    // Network failures, CORS issues, or server down
    throw new ApiError(
      0,
      'Unable to connect to the server. Please check your network connection.',
      networkErr
    );
  }

  if (!response.ok) {
    let errorDetail = 'An unexpected error occurred';
    let responseData = null;
    try {
      responseData = await response.json();
      errorDetail = responseData.detail || errorDetail;
    } catch {
      errorDetail = response.statusText || errorDetail;
    }

    if (response.status === 401) {
      localStorage.removeItem('access_token');
      // Dispatch unauthorized event to notify AuthContext to clear authenticated user state
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('auth:unauthorized'));
      }
    }

    throw new ApiError(response.status, errorDetail, responseData);
  }

  return response.json();
}
