import { apiRequest } from './api';
import type { Customer, CustomerCreateInput } from '../types';

/**
 * Customer Management Service
 * 
 * Uses explicit /api/v1/ prefix per Sprint 3B routing specification.
 */
export const customerService = {
  /**
   * Search customers by name, mobile number, or company name with debouncing support.
   */
  async searchCustomers(query: string, limit: number = 20): Promise<Customer[]> {
    const trimmed = query.trim();
    if (!trimmed) {
      return [];
    }
    const endpoint = `/api/v1/customers/?search=${encodeURIComponent(trimmed)}&limit=${limit}`;
    return apiRequest<Customer[]>(endpoint);
  },

  /**
   * List customers with pagination.
   */
  async listCustomers(params: { offset?: number; limit?: number; search?: string } = {}): Promise<Customer[]> {
    const searchParams = new URLSearchParams();
    if (params.offset !== undefined) searchParams.set('offset', String(params.offset));
    if (params.limit !== undefined) searchParams.set('limit', String(params.limit));
    if (params.search?.trim()) searchParams.set('search', params.search.trim());

    const qs = searchParams.toString();
    const endpoint = `/api/v1/customers/${qs ? `?${qs}` : ''}`;
    return apiRequest<Customer[]>(endpoint);
  },

  /**
   * Get single customer by ID.
   */
  async getCustomerById(id: string): Promise<Customer> {
    return apiRequest<Customer>(`/api/v1/customers/${id}`);
  },

  /**
   * Create a new customer record.
   * Throws ApiError (e.g., status 409 for duplicates, 422 for validation errors).
   */
  async createCustomer(data: CustomerCreateInput): Promise<Customer> {
    return apiRequest<Customer>('/api/v1/customers/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};
