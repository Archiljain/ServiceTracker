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

// ----------------------------------------------------
// Customer Types
// ----------------------------------------------------
export type CustomerType = 'individual' | 'business';

export interface Customer {
  id: string;
  full_name: string;
  mobile_number: string;
  email?: string | null;
  company_name?: string | null;
  customer_type: CustomerType;
  address?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerCreateInput {
  full_name: string;
  mobile_number: string;
  email?: string | null;
  company_name?: string | null;
  customer_type: CustomerType;
  address?: string | null;
}

// ----------------------------------------------------
// Service Request Enums and Types
// ----------------------------------------------------
export type ServiceRequestStatus = 
  | 'received'
  | 'diagnosing'
  | 'estimated'
  | 'approved'
  | 'repairing'
  | 'waiting_parts'
  | 'testing'
  | 'ready_for_delivery'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 
  | 'pending'
  | 'partial'
  | 'paid'
  | 'waived';

export type ServiceRequestUrgency = 'normal' | 'high' | 'urgent';

export type EstimateApprovalStatus = 'pending' | 'approved' | 'rejected';

export type EstimateDecisionType = 'approved' | 'rejected' | 'invalidated';

export type PaymentMethod = 'cash' | 'upi' | 'neft' | 'cheque' | 'card' | 'other';

export type PaymentTransactionType = 'payment' | 'waiver' | 'refund';

export interface ServiceStatusHistoryEntry {
  id: string;
  service_request_id: string;
  from_status?: ServiceRequestStatus | null;
  to_status: ServiceRequestStatus;
  changed_by_user_id?: string | null;
  changed_by_user?: User | null;
  internal_notes?: string | null;
  customer_visible_notes?: string | null;
  created_at: string;
}

export interface ServiceRequest {
  id: string;
  service_number: string;
  customer_id: string;
  machine_brand: string;
  machine_model: string;
  machine_category: string;
  machine_serial_number?: string | null;
  reported_problem: string;
  accessories_received?: string | null;
  condition_notes?: string | null;
  status: ServiceRequestStatus;
  payment_status: PaymentStatus;
  urgency: ServiceRequestUrgency;
  branch_id?: string | null;
  assigned_technician_id?: string | null;
  customer_progress_update?: string | null;
  approved_completion_date?: string | null;
  technician_notes?: string | null;
  required_parts?: any;
  estimated_cost?: string | number | null;
  final_charges?: string | number | null;
  estimate_approval_status?: EstimateApprovalStatus | null;
  estimate_approved_at?: string | null;
  estimate_approved_by_user_id?: string | null;
  estimate_approval_method?: string | null;
  estimate_approval_notes?: string | null;
  verified_by_user_id?: string | null;
  verified_at?: string | null;
  registered_by: string;
  created_at: string;
  updated_at: string;
  customer?: Customer | null;
  assigned_technician?: User | null;
}

export interface ServiceRequestCreateInput {
  customer_id: string;
  machine_brand: string;
  machine_model: string;
  machine_category: string;
  machine_serial_number?: string | null;
  reported_problem: string;
  accessories_received?: string | null;
  condition_notes?: string | null;
  urgency: ServiceRequestUrgency;
  branch_id?: string | null;
  assigned_technician_id?: string | null;
}

export interface ServiceRequestCreateResponse extends ServiceRequest {
  tracking_token: string;
}

export interface ServiceRequestDetailResponse extends ServiceRequest {
  registered_by_user?: User | null;
  branch?: any | null;
  status_history: ServiceStatusHistoryEntry[];
}

export interface ServiceRequestMetrics {
  total: number;
  total_active: number;
  in_diagnosis: number;
  under_repair: number;
  ready_or_delivered: number;
  ready_for_delivery: number;
}

// ----------------------------------------------------
// Office Operation & Technician Assignment Types
// ----------------------------------------------------
export interface TechnicianAssignRequest {
  technician_id: string;
  internal_notes?: string;
  reassignment_reason?: string;
}

export interface TechnicianAssignmentRecord {
  id: string;
  service_request_id: string;
  technician_id: string;
  technician_name?: string | null;
  assigned_by_user_id: string;
  assigned_by_name?: string | null;
  reassignment_reason?: string | null;
  assigned_at: string;
}

export interface OfficeQueueFilterParams {
  search?: string;
  status?: ServiceRequestStatus;
  payment_status?: PaymentStatus;
  urgency?: ServiceRequestUrgency;
  assigned_technician_id?: string;
  start_date?: string;
  end_date?: string;
  sort_by?: 'newest' | 'oldest' | 'urgency';
  skip?: number;
  offset?: number;
  limit?: number;
}

export interface EstimateUpdateRequest {
  estimated_cost: number | string;
  expected_completion_date?: string | null;
  customer_notes?: string | null;
  internal_notes?: string | null;
  transition_to_estimated?: boolean;
}

export interface EstimateDecisionRequest {
  decision: 'approved' | 'rejected';
  approval_method?: string | null;
  notes?: string | null;
}

export interface EstimateDecisionResponse {
  service_request_id: string;
  service_number: string;
  status: ServiceRequestStatus;
  estimate_approval_status: EstimateApprovalStatus;
  estimate_approved_at?: string | null;
  estimate_approved_by_user_id?: string | null;
  estimate_approval_method?: string | null;
  estimate_approval_notes?: string | null;
}

export interface EstimateApprovalHistoryRecord {
  id: string;
  service_request_id: string;
  estimate_amount: string | number;
  decision: EstimateDecisionType;
  decided_by_user_id: string;
  decided_by_name?: string | null;
  decided_at: string;
  communication_method?: string | null;
  notes?: string | null;
}

export interface OfficeCustomerUpdateRequest {
  customer_progress_update: string;
  internal_notes?: string | null;
}

export interface OfficeVerificationRequest {
  customer_progress_update?: string | null;
  internal_notes?: string | null;
  final_charges?: number | string | null;
}

export interface DeliveryRequest {
  customer_notes?: string | null;
  internal_notes?: string | null;
}

export interface PaymentTransactionCreate {
  amount: number | string;
  payment_method: PaymentMethod;
  reference_number?: string | null;
  notes?: string | null;
}

export interface PaymentWaiverCreate {
  amount: number | string;
  reason: string;
}

export interface PaymentTransactionRecord {
  id: string;
  service_request_id: string;
  amount: string | number;
  transaction_type: PaymentTransactionType;
  payment_method?: PaymentMethod | null;
  reference_number?: string | null;
  received_by_user_id: string;
  received_by_name?: string | null;
  received_at: string;
  notes?: string | null;
}

export interface PaymentSummaryResponse {
  service_request_id: string;
  service_number: string;
  authorized_amount?: string | number | null;
  final_charges?: string | number | null;
  total_paid: string | number;
  total_waived: string | number;
  total_refunded: string | number;
  total_credited: string | number;
  balance_due: string | number;
  payment_status: PaymentStatus;
  is_partially_waived: boolean;
  transactions: PaymentTransactionRecord[];
}

// ----------------------------------------------------
// Technician Portal Types
// ----------------------------------------------------
export interface TechnicianCustomerSummary {
  full_name: string;
  company_name?: string | null;
}

export interface TechnicianJobItem {
  id: string;
  service_number: string;
  customer_name: string;
  machine_brand: string;
  machine_model: string;
  machine_category: string;
  reported_problem: string;
  machine_serial_number?: string | null;
  urgency: ServiceRequestUrgency;
  status: ServiceRequestStatus;
  is_assigned_to_me?: boolean;
  created_at: string;
  updated_at: string;
}

export interface TechnicianJobDetail {
  id: string;
  service_number: string;
  customer: TechnicianCustomerSummary;
  machine_brand: string;
  machine_model: string;
  machine_category: string;
  machine_serial_number?: string | null;
  reported_problem: string;
  accessories_received?: string | null;
  condition_notes?: string | null;
  urgency: ServiceRequestUrgency;
  status: ServiceRequestStatus;
  technician_notes?: string | null;
  required_parts?: any;
  estimated_cost?: number | string | null;
  estimate_approval_status?: string | null;
  customer_progress_update?: string | null;
  status_history: ServiceStatusHistoryEntry[];
  created_at: string;
  updated_at: string;
}

export interface TechnicianWorkUpdateInput {
  technician_notes?: string | null;
  diagnosis_notes?: string | null;
  required_parts?: any;
  status?: ServiceRequestStatus | null;
}

