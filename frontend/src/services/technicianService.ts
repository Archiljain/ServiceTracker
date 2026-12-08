import { apiRequest } from './api';
import type {
  TechnicianJobItem,
  TechnicianJobDetail,
  TechnicianWorkUpdateInput,
  ServiceRequestStatus,
  ServiceRequestUrgency,
} from '../types';

export interface TechnicianJobFilterParams {
  status?: ServiceRequestStatus;
  urgency?: ServiceRequestUrgency;
  search?: string;
  skip?: number;
  offset?: number;
  limit?: number;
}

/**
 * Technician Portal API Service
 * 
 * Interacts with /api/v1/technician endpoints using the authenticated technician's JWT.
 */
export const technicianService = {
  /**
   * Get jobs assigned strictly to the authenticated technician.
   * Endpoint: GET /api/v1/technician/jobs/
   */
  async getTechnicianJobs(params: TechnicianJobFilterParams = {}): Promise<TechnicianJobItem[]> {
    const searchParams = new URLSearchParams();
    if (params.status) searchParams.set('status', params.status);
    if (params.urgency) searchParams.set('urgency', params.urgency);
    if (params.search?.trim()) searchParams.set('search', params.search.trim());
    if (params.skip !== undefined) searchParams.set('skip', String(params.skip));
    if (params.offset !== undefined) searchParams.set('offset', String(params.offset));
    if (params.limit !== undefined) searchParams.set('limit', String(params.limit));

    const qs = searchParams.toString();
    const endpoint = `/api/v1/technician/jobs/${qs ? `?${qs}` : ''}`;
    return apiRequest<TechnicianJobItem[]>(endpoint);
  },

  /**
   * Get full job details for an assigned job.
   * Endpoint: GET /api/v1/technician/jobs/{id}
   */
  async getTechnicianJobById(id: string): Promise<TechnicianJobDetail> {
    return apiRequest<TechnicianJobDetail>(`/api/v1/technician/jobs/${id}`);
  },

  /**
   * Claim an unassigned job for the authenticated technician ("Take Job").
   * Endpoint: POST /api/v1/technician/jobs/{id}/claim
   */
  async claimTechnicianJob(id: string): Promise<TechnicianJobItem> {
    return apiRequest<TechnicianJobItem>(`/api/v1/technician/jobs/${id}/claim`, {
      method: 'POST',
    });
  },

  /**
   * Submit diagnosis findings, required parts, and estimated repair cost.
   * Endpoint: POST /api/v1/technician/jobs/{id}/diagnosis-estimate
   */
  async submitDiagnosisEstimate(
    id: string,
    payload: {
      diagnosis_notes: string;
      required_parts?: Array<{ part_name: string; qty: number }> | null;
      estimated_cost: number;
    }
  ): Promise<TechnicianJobDetail> {
    return apiRequest<TechnicianJobDetail>(
      `/api/v1/technician/jobs/${id}/diagnosis-estimate`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  /**
   * Update diagnosis notes, work notes, required parts, and repair status.
   * Endpoint: PATCH /api/v1/technician/jobs/{id}/work-update
   */
  async updateTechnicianWork(
    id: string,
    payload: TechnicianWorkUpdateInput
  ): Promise<TechnicianJobDetail> {
    return apiRequest<TechnicianJobDetail>(
      `/api/v1/technician/jobs/${id}/work-update`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },
};
