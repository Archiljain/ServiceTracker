import { apiRequest } from './api';
import type { 
  ServiceRequest, 
  ServiceRequestCreateInput, 
  ServiceRequestCreateResponse, 
  ServiceRequestDetailResponse,
  ServiceRequestStatus,
  PaymentStatus,
  ServiceRequestUrgency,
  ServiceRequestMetrics,
  User,
  TechnicianAssignRequest,
  TechnicianAssignmentRecord,
  OfficeQueueFilterParams,
  EstimateUpdateRequest,
  EstimateDecisionRequest,
  EstimateDecisionResponse,
  EstimateApprovalHistoryRecord,
  OfficeCustomerUpdateRequest,
  OfficeVerificationRequest,
  DeliveryRequest,
  PaymentTransactionCreate,
  PaymentWaiverCreate,
  PaymentTransactionRecord,
  PaymentSummaryResponse
} from '../types';

export interface ServiceRequestFilterParams {
  search?: string;
  service_number?: string;
  customer_name?: string;
  customer_phone?: string;
  status?: ServiceRequestStatus;
  payment_status?: PaymentStatus;
  urgency?: ServiceRequestUrgency;
  machine_brand?: string;
  assigned_technician_id?: string;
  start_date?: string; // YYYY-MM-DD
  end_date?: string;   // YYYY-MM-DD
  offset?: number;
  limit?: number;
}

/**
 * Service Request Management Service
 * 
 * Uses explicit /api/v1/ prefix per Sprint 3B routing specification.
 */
export const serviceRequestService = {
  /**
   * Register a new service request intake.
   * Backend generates the unique Service ID (SR-YYYY-NNNN) and one-time tracking token.
   */
  async createServiceRequest(data: ServiceRequestCreateInput): Promise<ServiceRequestCreateResponse> {
    return apiRequest<ServiceRequestCreateResponse>('/api/v1/service-requests/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  /**
   * Search and filter service requests with backend pagination and deterministic sorting.
   */
  async listServiceRequests(params: ServiceRequestFilterParams = {}): Promise<ServiceRequest[]> {
    const searchParams = new URLSearchParams();

    if (params.search?.trim()) searchParams.set('search', params.search.trim());
    if (params.service_number?.trim()) searchParams.set('service_number', params.service_number.trim());
    if (params.customer_name?.trim()) searchParams.set('customer_name', params.customer_name.trim());
    if (params.customer_phone?.trim()) searchParams.set('customer_phone', params.customer_phone.trim());
    if (params.status) searchParams.set('status', params.status);
    if (params.payment_status) searchParams.set('payment_status', params.payment_status);
    if (params.urgency) searchParams.set('urgency', params.urgency);
    if (params.machine_brand?.trim()) searchParams.set('machine_brand', params.machine_brand.trim());
    if (params.assigned_technician_id) searchParams.set('assigned_technician_id', params.assigned_technician_id);
    if (params.start_date) searchParams.set('start_date', params.start_date);
    if (params.end_date) searchParams.set('end_date', params.end_date);
    if (params.offset !== undefined) searchParams.set('offset', String(params.offset));
    if (params.limit !== undefined) searchParams.set('limit', String(params.limit));

    const qs = searchParams.toString();
    const endpoint = `/api/v1/service-requests/${qs ? `?${qs}` : ''}`;
    return apiRequest<ServiceRequest[]>(endpoint);
  },

  /**
   * Retrieve full service request details including customer, machine, status history, and financial figures.
   */
  async getServiceRequestById(id: string): Promise<ServiceRequestDetailResponse> {
    return apiRequest<ServiceRequestDetailResponse>(`/api/v1/service-requests/${id}`);
  },

  /**
   * Resolve a service request by ID or service number (e.g. 'SR-2026-0001').
   */
  async getServiceRequestByIdOrNumber(idOrNumber: string): Promise<ServiceRequestDetailResponse> {
    // If it looks like a standard UUID (contains hyphens and hex 32 chars)
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrNumber.trim());
    if (isUuid) {
      return this.getServiceRequestById(idOrNumber.trim());
    }

    // Otherwise, search by service_number
    const list = await this.listServiceRequests({ service_number: idOrNumber.trim(), limit: 1 });
    if (!list || list.length === 0) {
      throw new Error(`Service request '${idOrNumber}' not found.`);
    }
    return this.getServiceRequestById(list[0].id);
  },

  /**
   * Fetch aggregate pipeline metrics across the entire database matching optional filters.
   * Completely avoids partial pagination bias.
   */
  async getMetrics(params: ServiceRequestFilterParams = {}): Promise<ServiceRequestMetrics> {
    const searchParams = new URLSearchParams();
    if (params.search?.trim()) searchParams.set('search', params.search.trim());
    if (params.service_number?.trim()) searchParams.set('service_number', params.service_number.trim());
    if (params.customer_name?.trim()) searchParams.set('customer_name', params.customer_name.trim());
    if (params.customer_phone?.trim()) searchParams.set('customer_phone', params.customer_phone.trim());
    if (params.status) searchParams.set('status', params.status);
    if (params.payment_status) searchParams.set('payment_status', params.payment_status);
    if (params.urgency) searchParams.set('urgency', params.urgency);
    if (params.machine_brand?.trim()) searchParams.set('machine_brand', params.machine_brand.trim());
    if (params.assigned_technician_id) searchParams.set('assigned_technician_id', params.assigned_technician_id);
    if (params.start_date) searchParams.set('start_date', params.start_date);
    if (params.end_date) searchParams.set('end_date', params.end_date);

    const qs = searchParams.toString();
    const endpoint = `/api/v1/service-requests/metrics${qs ? `?${qs}` : ''}`;
    return apiRequest<ServiceRequestMetrics>(endpoint);
  },

  /**
   * Retrieve list of active technicians for filter dropdowns and assignments.
   * Endpoint: GET /api/v1/office/technicians
   */
  async getActiveTechnicians(): Promise<User[]> {
    return apiRequest<User[]>('/api/v1/office/technicians');
  },

  /**
   * Retrieve office service requests queue with server-side filters and sorting.
   * Endpoint: GET /api/v1/office/queue
   */
  async getOfficeQueue(params: OfficeQueueFilterParams = {}): Promise<ServiceRequest[]> {
    const searchParams = new URLSearchParams();
    if (params.search?.trim()) searchParams.set('search', params.search.trim());
    if (params.status) searchParams.set('status', params.status);
    if (params.payment_status) searchParams.set('payment_status', params.payment_status);
    if (params.urgency) searchParams.set('urgency', params.urgency);
    if (params.assigned_technician_id) searchParams.set('assigned_technician_id', params.assigned_technician_id);
    if (params.start_date) searchParams.set('start_date', params.start_date);
    if (params.end_date) searchParams.set('end_date', params.end_date);
    if (params.sort_by) searchParams.set('sort_by', params.sort_by);
    if (params.skip !== undefined) searchParams.set('skip', String(params.skip));
    if (params.offset !== undefined) searchParams.set('offset', String(params.offset));
    if (params.limit !== undefined) searchParams.set('limit', String(params.limit));

    const qs = searchParams.toString();
    const endpoint = `/api/v1/office/queue${qs ? `?${qs}` : ''}`;
    return apiRequest<ServiceRequest[]>(endpoint);
  },

  /**
   * Assign or reassign a technician to a service request.
   * Endpoint: PATCH /api/v1/office/requests/{id}/assign
   */
  async assignTechnician(
    serviceRequestId: string,
    payload: TechnicianAssignRequest
  ): Promise<ServiceRequestDetailResponse> {
    return apiRequest<ServiceRequestDetailResponse>(
      `/api/v1/office/requests/${serviceRequestId}/assign`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  /**
   * Retrieve chronological technician assignment and reassignment audit history.
   * Endpoint: GET /api/v1/office/requests/{id}/assignments
   */
  async getTechnicianAssignments(
    serviceRequestId: string
  ): Promise<TechnicianAssignmentRecord[]> {
    return apiRequest<TechnicianAssignmentRecord[]>(
      `/api/v1/office/requests/${serviceRequestId}/assignments`
    );
  },

  /**
   * Create or update repair estimate and target completion date.
   * Endpoint: PATCH /api/v1/office/requests/{id}/estimate
   */
  async updateEstimate(
    serviceRequestId: string,
    payload: EstimateUpdateRequest
  ): Promise<ServiceRequestDetailResponse> {
    return apiRequest<ServiceRequestDetailResponse>(
      `/api/v1/office/requests/${serviceRequestId}/estimate`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  /**
   * Record customer estimate approval or rejection logged by office staff.
   * Endpoint: POST /api/v1/office/requests/{id}/estimate-decision
   */
  async recordEstimateDecision(
    serviceRequestId: string,
    payload: EstimateDecisionRequest
  ): Promise<EstimateDecisionResponse> {
    return apiRequest<EstimateDecisionResponse>(
      `/api/v1/office/requests/${serviceRequestId}/estimate-decision`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  /**
   * Retrieve chronological estimate approval, rejection, and invalidation history.
   * Endpoint: GET /api/v1/office/requests/{id}/estimate-history
   */
  async getEstimateHistory(
    serviceRequestId: string
  ): Promise<EstimateApprovalHistoryRecord[]> {
    return apiRequest<EstimateApprovalHistoryRecord[]>(
      `/api/v1/office/requests/${serviceRequestId}/estimate-history`
    );
  },

  /**
   * Verify completed technician testing and mark machine ready for delivery.
   * Endpoint: POST /api/v1/office/requests/{id}/verify
   */
  async verifyServiceRequest(
    serviceRequestId: string,
    payload: OfficeVerificationRequest
  ): Promise<ServiceRequestDetailResponse> {
    return apiRequest<ServiceRequestDetailResponse>(
      `/api/v1/office/requests/${serviceRequestId}/verify`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  /**
   * Retrieve payment transaction ledger and aggregate payment summary.
   * Endpoint: GET /api/v1/office/requests/{id}/payments
   */
  async getPaymentSummary(
    serviceRequestId: string
  ): Promise<PaymentSummaryResponse> {
    return apiRequest<PaymentSummaryResponse>(
      `/api/v1/office/requests/${serviceRequestId}/payments`
    );
  },

  /**
   * Record a customer payment transaction.
   * Endpoint: POST /api/v1/office/requests/{id}/payments
   */
  async recordPayment(
    serviceRequestId: string,
    payload: PaymentTransactionCreate
  ): Promise<PaymentTransactionRecord> {
    return apiRequest<PaymentTransactionRecord>(
      `/api/v1/office/requests/${serviceRequestId}/payments`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  /**
   * Record a management-approved fee waiver.
   * Endpoint: POST /api/v1/office/requests/{id}/waiver
   */
  async recordWaiver(
    serviceRequestId: string,
    payload: PaymentWaiverCreate
  ): Promise<PaymentTransactionRecord> {
    return apiRequest<PaymentTransactionRecord>(
      `/api/v1/office/requests/${serviceRequestId}/waiver`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  /**
   * Confirm machine handover / delivery to customer.
   * Endpoint: POST /api/v1/office/requests/{id}/deliver
   */
  async deliverServiceRequest(
    serviceRequestId: string,
    payload: DeliveryRequest
  ): Promise<ServiceRequestDetailResponse> {
    return apiRequest<ServiceRequestDetailResponse>(
      `/api/v1/office/requests/${serviceRequestId}/deliver`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  /**
   * Publish an official customer-visible progress update.
   * Endpoint: POST /api/v1/office/requests/{id}/customer-update
   */
  async publishCustomerUpdate(
    serviceRequestId: string,
    payload: OfficeCustomerUpdateRequest
  ): Promise<ServiceRequestDetailResponse> {
    return apiRequest<ServiceRequestDetailResponse>(
      `/api/v1/office/requests/${serviceRequestId}/customer-update`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },
};

export { technicianService } from './technicianService';
