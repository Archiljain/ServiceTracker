import re
from datetime import datetime, date
from decimal import Decimal
from typing import Optional, List, Any
import uuid
from pydantic import BaseModel, EmailStr, ConfigDict, Field, field_validator, model_validator
from app.models import (
    UserRole,
    CustomerType,
    ServiceRequestStatus,
    PaymentStatus,
    ServiceRequestUrgency,
    EstimateApprovalStatus,
    EstimateDecisionType,
    PaymentMethod,
    PaymentTransactionType,
)


# --------------------------------------------------------
# Token & Auth Schemas
# --------------------------------------------------------
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenData(BaseModel):
    user_id: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


# --------------------------------------------------------
# User Schemas
# --------------------------------------------------------
class UserBase(BaseModel):
    email: EmailStr
    full_name: str
    phone: Optional[str] = None
    role: UserRole = UserRole.OFFICE
    is_active: bool = True


class UserCreate(UserBase):
    password: str = Field(..., min_length=6)


class UserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    full_name: Optional[str] = None
    phone: Optional[str] = None
    role: Optional[UserRole] = None
    is_active: Optional[bool] = None
    password: Optional[str] = Field(None, min_length=6)


class UserResponse(UserBase):
    id: uuid.UUID
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --------------------------------------------------------
# Branch Schemas
# --------------------------------------------------------
class BranchBase(BaseModel):
    branch_name: str
    address: Optional[str] = None
    is_active: bool = True


class BranchCreate(BranchBase):
    pass


class BranchResponse(BranchBase):
    id: uuid.UUID
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --------------------------------------------------------
# Customer Schemas
# --------------------------------------------------------
class CustomerBase(BaseModel):
    full_name: str
    mobile_number: str
    email: Optional[EmailStr] = None
    company_name: Optional[str] = None
    customer_type: CustomerType = CustomerType.INDIVIDUAL
    address: Optional[str] = None


class CustomerCreate(CustomerBase):
    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Customer full name cannot be blank.")
        return cleaned

    @field_validator("mobile_number")
    @classmethod
    def validate_mobile_number(cls, v: str) -> str:
        cleaned = v.strip()
        digits = re.sub(r"\D", "", cleaned)
        if len(digits) < 10 or len(digits) > 15:
            raise ValueError("Mobile number must contain between 10 and 15 digits.")
        return cleaned

    @model_validator(mode="after")
    def validate_company_for_business(self):
        if self.customer_type == CustomerType.BUSINESS:
            if not self.company_name or not self.company_name.strip():
                raise ValueError("Company name is required for business customers.")
        return self


class CustomerUpdate(BaseModel):
    full_name: Optional[str] = None
    mobile_number: Optional[str] = None
    email: Optional[EmailStr] = None
    company_name: Optional[str] = None
    customer_type: Optional[CustomerType] = None
    address: Optional[str] = None

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            cleaned = v.strip()
            if not cleaned:
                raise ValueError("Customer full name cannot be blank.")
            return cleaned
        return v

    @field_validator("mobile_number")
    @classmethod
    def validate_mobile_number(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            cleaned = v.strip()
            digits = re.sub(r"\D", "", cleaned)
            if len(digits) < 10 or len(digits) > 15:
                raise ValueError("Mobile number must contain between 10 and 15 digits.")
            return cleaned
        return v

    @model_validator(mode="after")
    def validate_company_for_business(self):
        if self.customer_type == CustomerType.BUSINESS:
            if self.company_name is not None and not self.company_name.strip():
                raise ValueError("Company name is required for business customers.")
        return self


class CustomerResponse(CustomerBase):
    id: uuid.UUID
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --------------------------------------------------------
# Service Status History Schemas
# --------------------------------------------------------
class ServiceStatusHistoryResponse(BaseModel):
    id: uuid.UUID
    service_request_id: uuid.UUID
    from_status: Optional[ServiceRequestStatus] = None
    to_status: ServiceRequestStatus
    changed_by_user_id: Optional[uuid.UUID] = None
    changed_by_user: Optional[UserResponse] = None
    internal_notes: Optional[str] = None
    customer_visible_notes: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --------------------------------------------------------
# Service Request Schemas
# --------------------------------------------------------
class ServiceRequestBase(BaseModel):
    machine_brand: str
    machine_model: str
    machine_category: str
    machine_serial_number: Optional[str] = None
    reported_problem: str
    accessories_received: Optional[str] = None
    condition_notes: Optional[str] = None
    urgency: ServiceRequestUrgency = ServiceRequestUrgency.NORMAL
    branch_id: Optional[uuid.UUID] = None


class ServiceRequestCreate(ServiceRequestBase):
    customer_id: uuid.UUID
    serial_number: Optional[str] = None
    assigned_technician_id: Optional[uuid.UUID] = None

    @field_validator("machine_brand", "machine_model", "machine_category", "reported_problem")
    @classmethod
    def validate_non_empty(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @model_validator(mode="after")
    def populate_serial_number(self):
        if not self.machine_serial_number and self.serial_number:
            self.machine_serial_number = self.serial_number.strip()
        elif self.machine_serial_number:
            self.machine_serial_number = self.machine_serial_number.strip()
        return self


class ServiceRequestResponse(ServiceRequestBase):
    id: uuid.UUID
    service_number: str
    customer_id: uuid.UUID
    status: ServiceRequestStatus
    payment_status: PaymentStatus
    assigned_technician_id: Optional[uuid.UUID] = None
    customer_progress_update: Optional[str] = None
    approved_completion_date: Optional[date] = None
    technician_notes: Optional[str] = None
    required_parts: Optional[Any] = None
    estimated_cost: Optional[Decimal] = None
    final_charges: Optional[Decimal] = None
    estimate_approval_status: EstimateApprovalStatus = EstimateApprovalStatus.PENDING
    estimate_approved_at: Optional[datetime] = None
    estimate_approved_by_user_id: Optional[uuid.UUID] = None
    estimate_approval_method: Optional[str] = None
    estimate_approval_notes: Optional[str] = None
    verified_by_user_id: Optional[uuid.UUID] = None
    verified_at: Optional[datetime] = None
    registered_by: uuid.UUID
    created_at: datetime
    updated_at: datetime
    customer: Optional[CustomerResponse] = None
    assigned_technician: Optional[UserResponse] = None

    model_config = ConfigDict(from_attributes=True)


class ServiceRequestCreateResponse(ServiceRequestResponse):
    tracking_token: str  # raw public token returned ONLY at registration time


class ServiceRequestDetailResponse(ServiceRequestResponse):
    customer: CustomerResponse
    registered_by_user: Optional[UserResponse] = None
    branch: Optional[BranchResponse] = None
    status_history: List[ServiceStatusHistoryResponse] = []


# --------------------------------------------------------
# Technician Schemas
# --------------------------------------------------------
class TechnicianCustomerSummary(BaseModel):
    full_name: str
    company_name: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class TechnicianJobItemResponse(BaseModel):
    id: uuid.UUID
    service_number: str
    customer_name: str
    machine_brand: str
    machine_model: str
    machine_category: str
    reported_problem: str
    machine_serial_number: Optional[str] = None
    urgency: ServiceRequestUrgency
    status: ServiceRequestStatus
    is_assigned_to_me: bool = True
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TechnicianJobDetailResponse(BaseModel):
    id: uuid.UUID
    service_number: str
    customer: TechnicianCustomerSummary
    machine_brand: str
    machine_model: str
    machine_category: str
    machine_serial_number: Optional[str] = None
    reported_problem: str
    accessories_received: Optional[str] = None
    condition_notes: Optional[str] = None
    urgency: ServiceRequestUrgency
    status: ServiceRequestStatus
    technician_notes: Optional[str] = None
    required_parts: Optional[Any] = None
    customer_progress_update: Optional[str] = None
    status_history: List[ServiceStatusHistoryResponse] = []
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TechnicianDiagnosisEstimateRequest(BaseModel):
    diagnosis_notes: str = Field(..., min_length=1)
    required_parts: Optional[Any] = None
    estimated_cost: Decimal = Field(..., ge=0)

    @field_validator("diagnosis_notes")
    @classmethod
    def validate_diagnosis_notes(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Diagnosis notes cannot be blank.")
        return cleaned


class TechnicianWorkUpdateRequest(BaseModel):
    technician_notes: Optional[str] = None
    diagnosis_notes: Optional[str] = None
    required_parts: Optional[Any] = None
    status: Optional[ServiceRequestStatus] = None

    # Prohibited fields to catch and provide explicit error
    customer_progress_update: Optional[Any] = None
    payment_status: Optional[Any] = None
    estimated_cost: Optional[Any] = None
    final_charges: Optional[Any] = None
    assigned_technician_id: Optional[Any] = None


# --------------------------------------------------------
# Public Tracking Schemas
# --------------------------------------------------------
class PublicTimelineEntry(BaseModel):
    status: ServiceRequestStatus
    message: str
    timestamp: datetime

    model_config = ConfigDict(from_attributes=True)


class PublicTrackingResponse(BaseModel):
    # Service information
    service_number: str
    machine_brand: str
    machine_model: str
    machine_category: str
    machine_serial_number: Optional[str] = None
    created_at: datetime
    status: ServiceRequestStatus
    customer_progress_update: Optional[str] = None

    # Customer information
    customer_name: str
    masked_mobile_number: Optional[str] = None

    # Progress timeline
    timeline: List[PublicTimelineEntry] = []

    model_config = ConfigDict(from_attributes=True)


# --------------------------------------------------------
# Office Operation Schemas
# --------------------------------------------------------
class TechnicianAssignRequest(BaseModel):
    technician_id: uuid.UUID
    internal_notes: Optional[str] = None
    reassignment_reason: Optional[str] = None

    @field_validator("reassignment_reason", "internal_notes")
    @classmethod
    def strip_whitespace(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            v_stripped = v.strip()
            return v_stripped if v_stripped else None
        return None


class TechnicianAssignmentResponse(BaseModel):
    id: uuid.UUID
    service_request_id: uuid.UUID
    technician_id: uuid.UUID
    technician_name: Optional[str] = None
    assigned_by_user_id: uuid.UUID
    assigned_by_name: Optional[str] = None
    reassignment_reason: Optional[str] = None
    assigned_at: datetime

    model_config = ConfigDict(from_attributes=True)


class EstimateUpdateRequest(BaseModel):
    estimated_cost: Decimal = Field(..., ge=0, description="Estimated repair cost in Decimal")
    expected_completion_date: Optional[date] = None
    customer_notes: Optional[str] = None
    internal_notes: Optional[str] = None
    transition_to_estimated: bool = True

    @field_validator("customer_notes", "internal_notes")
    @classmethod
    def strip_optional_notes(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            cleaned = v.strip()
            return cleaned if cleaned else None
        return None


class EstimateDecisionRequest(BaseModel):
    decision: EstimateApprovalStatus = Field(..., description="Approved or rejected")
    approval_method: Optional[str] = Field(None, max_length=50, description="phone, whatsapp, in_person, email, etc.")
    notes: Optional[str] = None

    @field_validator("decision")
    @classmethod
    def validate_decision(cls, v: EstimateApprovalStatus) -> EstimateApprovalStatus:
        if v not in [EstimateApprovalStatus.APPROVED, EstimateApprovalStatus.REJECTED]:
            raise ValueError("Decision must be either 'approved' or 'rejected'")
        return v

    @field_validator("approval_method", "notes")
    @classmethod
    def strip_optional_fields(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            cleaned = v.strip()
            return cleaned if cleaned else None
        return None


class EstimateDecisionResponse(BaseModel):
    service_request_id: uuid.UUID
    service_number: str
    status: ServiceRequestStatus
    estimate_approval_status: EstimateApprovalStatus
    estimate_approved_at: Optional[datetime] = None
    estimate_approved_by_user_id: Optional[uuid.UUID] = None
    estimate_approval_method: Optional[str] = None
    estimate_approval_notes: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class EstimateApprovalHistoryResponse(BaseModel):
    id: uuid.UUID
    service_request_id: uuid.UUID
    estimate_amount: Decimal
    decision: EstimateDecisionType
    decided_by_user_id: uuid.UUID
    decided_by_name: Optional[str] = None
    decided_at: datetime
    communication_method: Optional[str] = None
    notes: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class OfficeCustomerUpdateRequest(BaseModel):
    """
    Office/Admin customer-facing progress update request.
    
    SECURITY & DATA DISCLOSURE WARNING:
    The 'customer_progress_update' field is immediately public on the customer tracking portal.
    Staff MUST NOT enter internal notes, outstanding payment balances, confidential supplier/parts pricing,
    or sensitive customer personal information in this field. Use 'internal_notes' for internal office records.
    """
    customer_progress_update: str = Field(
        ...,
        min_length=1,
        description="Public customer-visible progress note. Staff must not enter internal notes, payment balances, or confidential pricing."
    )
    internal_notes: Optional[str] = Field(
        None,
        description="Confidential internal office notes (strictly hidden from the public tracking portal)"
    )

    @field_validator("customer_progress_update")
    @classmethod
    def validate_customer_progress_update(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Customer progress update cannot be blank or whitespace-only.")
        return cleaned

    @field_validator("internal_notes")
    @classmethod
    def strip_internal_notes(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            cleaned = v.strip()
            return cleaned if cleaned else None
        return None


class PaymentTransactionCreate(BaseModel):
    amount: Decimal = Field(..., gt=0, description="Payment amount must be greater than zero")
    payment_method: PaymentMethod = Field(..., description="Method of payment: cash, upi, neft, cheque, card, other")
    reference_number: Optional[str] = Field(None, max_length=100, description="UTR, transaction ID, or cheque number")
    notes: Optional[str] = None
    transaction_type: Optional[PaymentTransactionType] = Field(
        None,
        description="Only 'payment' is allowed on the ordinary payment endpoint; refunds/waivers are rejected.",
    )

    @field_validator("reference_number", "notes")
    @classmethod
    def strip_optional_text(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            cleaned = v.strip()
            return cleaned if cleaned else None
        return None


class PaymentWaiverCreate(BaseModel):
    amount: Decimal = Field(..., gt=0, description="Waiver amount must be greater than zero")
    reason: str = Field(..., min_length=1, description="Justification/reason for waiving the payment")

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Waiver reason cannot be blank or whitespace-only.")
        return cleaned


class PaymentRefundCreate(BaseModel):
    amount: Decimal = Field(..., gt=0, description="Refund amount must be greater than zero")
    payment_method: PaymentMethod = Field(..., description="Method of refund: cash, upi, neft, cheque, card, other")
    reference_number: Optional[str] = Field(None, max_length=100, description="Refund reference or UTR")
    reason: str = Field(..., min_length=1, description="Reason for issuing the refund")

    @field_validator("reason")
    @classmethod
    def validate_refund_reason(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Refund reason cannot be blank or whitespace-only.")
        return cleaned

    @field_validator("reference_number")
    @classmethod
    def strip_refund_ref(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            cleaned = v.strip()
            return cleaned if cleaned else None
        return None


class PaymentTransactionResponse(BaseModel):
    id: uuid.UUID
    service_request_id: uuid.UUID
    amount: Decimal
    transaction_type: PaymentTransactionType
    payment_method: Optional[PaymentMethod] = None
    reference_number: Optional[str] = None
    received_by_user_id: uuid.UUID
    received_by_name: Optional[str] = None
    received_at: datetime
    notes: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class PaymentSummaryResponse(BaseModel):
    service_request_id: uuid.UUID
    service_number: str
    authorized_amount: Optional[Decimal] = None
    final_charges: Optional[Decimal] = None
    total_paid: Decimal
    total_waived: Decimal
    total_refunded: Decimal = Decimal("0.00")
    total_credited: Decimal
    balance_due: Decimal
    payment_status: PaymentStatus
    is_partially_waived: bool = False
    transactions: List[PaymentTransactionResponse] = []

    model_config = ConfigDict(from_attributes=True)


class OfficeVerificationRequest(BaseModel):
    customer_progress_update: Optional[str] = None
    internal_notes: Optional[str] = None
    final_charges: Optional[Decimal] = Field(None, ge=0)

    @field_validator("customer_progress_update", "internal_notes")
    @classmethod
    def strip_verification_notes(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            cleaned = v.strip()
            return cleaned if cleaned else None
        return None


class DeliveryRequest(BaseModel):
    customer_notes: Optional[str] = None
    internal_notes: Optional[str] = None

    @field_validator("customer_notes", "internal_notes")
    @classmethod
    def strip_delivery_notes(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            cleaned = v.strip()
            return cleaned if cleaned else None
        return None


class PaymentUpdateRequest(BaseModel):
    payment_status: PaymentStatus
    final_charges: Optional[Decimal] = Field(None, ge=0)
    internal_notes: Optional[str] = None

