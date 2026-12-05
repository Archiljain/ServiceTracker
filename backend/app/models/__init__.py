import enum
import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Column,
    String,
    Boolean,
    DateTime,
    Date,
    ForeignKey,
    Text,
    Enum,
    Numeric,
    JSON,
    Integer,
    CheckConstraint,
)
from sqlalchemy.orm import relationship
from app.core.database import Base, GUID


class UserRole(str, enum.Enum):
    ADMIN = "admin"
    OFFICE = "office"
    TECHNICIAN = "technician"


class User(Base):
    __tablename__ = "users"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    full_name = Column(String(255), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    phone = Column(String(50), nullable=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(
        Enum(UserRole, name="user_role", values_callable=lambda x: [e.value for e in x]),
        nullable=False,
        default=UserRole.OFFICE,
    )
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    # Relationships
    service_requests_registered = relationship(
        "ServiceRequest",
        back_populates="registered_by_user",
        foreign_keys="ServiceRequest.registered_by",
    )
    service_requests_assigned = relationship(
        "ServiceRequest",
        back_populates="assigned_technician",
        foreign_keys="ServiceRequest.assigned_technician_id",
    )
    service_requests_verified = relationship(
        "ServiceRequest",
        back_populates="verified_by_user",
        foreign_keys="ServiceRequest.verified_by_user_id",
    )
    status_history_entries = relationship(
        "ServiceStatusHistory",
        back_populates="changed_by_user",
        foreign_keys="ServiceStatusHistory.changed_by_user_id",
    )
    technician_assignments_received = relationship(
        "TechnicianAssignment",
        back_populates="technician",
        foreign_keys="TechnicianAssignment.technician_id",
    )
    technician_assignments_made = relationship(
        "TechnicianAssignment",
        back_populates="assigned_by_user",
        foreign_keys="TechnicianAssignment.assigned_by_user_id",
    )
    payment_transactions_received = relationship(
        "PaymentTransaction",
        back_populates="received_by_user",
        foreign_keys="PaymentTransaction.received_by_user_id",
    )
    estimate_approval_decisions = relationship(
        "EstimateApprovalHistory",
        back_populates="decided_by_user",
        foreign_keys="EstimateApprovalHistory.decided_by_user_id",
    )
    estimates_approved = relationship(
        "ServiceRequest",
        back_populates="estimate_approved_by_user",
        foreign_keys="ServiceRequest.estimate_approved_by_user_id",
    )


class Branch(Base):
    __tablename__ = "branches"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    branch_name = Column(String(255), nullable=False, index=True)
    address = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    # Relationships
    service_requests = relationship("ServiceRequest", back_populates="branch")


class CustomerType(str, enum.Enum):
    INDIVIDUAL = "individual"
    BUSINESS = "business"


class Customer(Base):
    __tablename__ = "customers"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    full_name = Column(String(255), nullable=False, index=True)
    mobile_number = Column(String(50), nullable=False, index=True)
    email = Column(String(255), nullable=True, index=True)
    company_name = Column(String(255), nullable=True)
    customer_type = Column(
        Enum(CustomerType, name="customer_type", values_callable=lambda x: [e.value for e in x]),
        nullable=False,
        default=CustomerType.INDIVIDUAL,
        server_default="individual",
    )
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    # Relationships
    service_requests = relationship("ServiceRequest", back_populates="customer")


class ServiceRequestStatus(str, enum.Enum):
    RECEIVED = "received"
    DIAGNOSING = "diagnosing"
    ESTIMATED = "estimated"
    APPROVED = "approved"
    REPAIRING = "repairing"
    WAITING_PARTS = "waiting_parts"
    TESTING = "testing"
    READY_FOR_DELIVERY = "ready_for_delivery"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"


class PaymentStatus(str, enum.Enum):
    PENDING = "pending"
    PARTIAL = "partial"
    PAID = "paid"
    WAIVED = "waived"


class ServiceRequestUrgency(str, enum.Enum):
    NORMAL = "normal"
    HIGH = "high"
    URGENT = "urgent"


class EstimateApprovalStatus(str, enum.Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class EstimateDecisionType(str, enum.Enum):
    APPROVED = "approved"
    REJECTED = "rejected"
    INVALIDATED = "invalidated"


class PaymentMethod(str, enum.Enum):
    CASH = "cash"
    UPI = "upi"
    NEFT = "neft"
    CHEQUE = "cheque"
    CARD = "card"
    OTHER = "other"


class PaymentTransactionType(str, enum.Enum):
    PAYMENT = "payment"
    WAIVER = "waiver"
    REFUND = "refund"


class ServiceRequest(Base):
    __tablename__ = "service_requests"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    service_number = Column(String(50), unique=True, index=True, nullable=False)
    customer_id = Column(
        GUID,
        ForeignKey("customers.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    # Machine Details
    machine_brand = Column(String(100), nullable=False, index=True)
    machine_model = Column(String(100), nullable=False, index=True)
    machine_category = Column(String(100), nullable=False)
    machine_serial_number = Column(String(100), nullable=True, index=True)  # Allowed to be optional

    # Problem & Intake Details
    reported_problem = Column(Text, nullable=False)
    accessories_received = Column(Text, nullable=True)
    condition_notes = Column(Text, nullable=True)

    # Status & Payment
    status = Column(
        Enum(
            ServiceRequestStatus,
            name="service_request_status",
            values_callable=lambda x: [e.value for e in x],
        ),
        default=ServiceRequestStatus.RECEIVED,
        nullable=False,
        index=True,
    )
    payment_status = Column(
        Enum(
            PaymentStatus,
            name="payment_status",
            values_callable=lambda x: [e.value for e in x],
        ),
        default=PaymentStatus.PENDING,
        nullable=False,
        index=True,
    )

    # Priority / Urgency
    urgency = Column(
        Enum(
            ServiceRequestUrgency,
            name="service_request_urgency",
            values_callable=lambda x: [e.value for e in x],
        ),
        default=ServiceRequestUrgency.NORMAL,
        server_default="normal",
        nullable=False,
        index=True,
    )

    # Technician Assignment
    assigned_technician_id = Column(
        GUID,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # Tracking & Customer Communication
    tracking_token_hash = Column(String(64), unique=True, index=True, nullable=True)
    customer_progress_update = Column(Text, nullable=True)
    approved_completion_date = Column(Date, nullable=True)

    # Technician Work Log
    technician_notes = Column(Text, nullable=True)
    required_parts = Column(JSON, nullable=True)

    # Financial Estimates & Invoicing (Numeric, never String)
    estimated_cost = Column(Numeric(12, 2), nullable=True)
    final_charges = Column(Numeric(12, 2), nullable=True)

    # Estimate Approval Audit
    estimate_approval_status = Column(
        Enum(
            EstimateApprovalStatus,
            name="estimate_approval_status",
            values_callable=lambda x: [e.value for e in x],
        ),
        default=EstimateApprovalStatus.PENDING,
        server_default="pending",
        nullable=False,
        index=True,
    )
    estimate_approved_at = Column(DateTime(timezone=True), nullable=True)
    estimate_approved_by_user_id = Column(
        GUID,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    estimate_approval_method = Column(String(50), nullable=True)
    estimate_approval_notes = Column(Text, nullable=True)

    # Office Verification
    verified_by_user_id = Column(
        GUID,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    verified_at = Column(DateTime(timezone=True), nullable=True)

    # Foreign Keys & Organization
    registered_by = Column(
        GUID,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    branch_id = Column(
        GUID,
        ForeignKey("branches.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # Timestamps
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    # Relationships
    customer = relationship("Customer", back_populates="service_requests")
    registered_by_user = relationship(
        "User",
        back_populates="service_requests_registered",
        foreign_keys=[registered_by],
    )
    assigned_technician = relationship(
        "User",
        back_populates="service_requests_assigned",
        foreign_keys=[assigned_technician_id],
    )
    verified_by_user = relationship(
        "User",
        back_populates="service_requests_verified",
        foreign_keys=[verified_by_user_id],
    )
    estimate_approved_by_user = relationship(
        "User",
        back_populates="estimates_approved",
        foreign_keys=[estimate_approved_by_user_id],
    )
    branch = relationship("Branch", back_populates="service_requests")
    status_history = relationship(
        "ServiceStatusHistory",
        back_populates="service_request",
        cascade="all, delete-orphan",
        order_by="ServiceStatusHistory.created_at.asc()",
    )
    technician_assignments = relationship(
        "TechnicianAssignment",
        back_populates="service_request",
        order_by="TechnicianAssignment.assigned_at.desc()",
    )
    estimate_approval_history = relationship(
        "EstimateApprovalHistory",
        back_populates="service_request",
        order_by="EstimateApprovalHistory.decided_at.desc()",
    )
    payment_transactions = relationship(
        "PaymentTransaction",
        back_populates="service_request",
        order_by="PaymentTransaction.received_at.desc()",
    )


class ServiceStatusHistory(Base):
    __tablename__ = "service_status_history"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    service_request_id = Column(
        GUID,
        ForeignKey("service_requests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    from_status = Column(
        Enum(
            ServiceRequestStatus,
            name="service_request_status",
            values_callable=lambda x: [e.value for e in x],
            create_constraint=False,
        ),
        nullable=True,
    )
    to_status = Column(
        Enum(
            ServiceRequestStatus,
            name="service_request_status",
            values_callable=lambda x: [e.value for e in x],
            create_constraint=False,
        ),
        nullable=False,
    )
    changed_by_user_id = Column(
        GUID,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    internal_notes = Column(Text, nullable=True)
    customer_visible_notes = Column(Text, nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
        index=True,
    )

    # Relationships
    service_request = relationship("ServiceRequest", back_populates="status_history")
    changed_by_user = relationship(
        "User",
        back_populates="status_history_entries",
        foreign_keys=[changed_by_user_id],
    )


class ServiceIdSequence(Base):
    __tablename__ = "service_id_sequences"

    year = Column(Integer, primary_key=True)
    last_seq = Column(Integer, nullable=False, default=0)


class TechnicianAssignment(Base):
    __tablename__ = "technician_assignments"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    service_request_id = Column(
        GUID,
        ForeignKey("service_requests.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    technician_id = Column(
        GUID,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    assigned_by_user_id = Column(
        GUID,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    reassignment_reason = Column(Text, nullable=True)
    assigned_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
        index=True,
    )

    # Relationships
    service_request = relationship("ServiceRequest", back_populates="technician_assignments")
    technician = relationship(
        "User",
        back_populates="technician_assignments_received",
        foreign_keys=[technician_id],
    )
    assigned_by_user = relationship(
        "User",
        back_populates="technician_assignments_made",
        foreign_keys=[assigned_by_user_id],
    )


class EstimateApprovalHistory(Base):
    __tablename__ = "estimate_approval_history"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    service_request_id = Column(
        GUID,
        ForeignKey("service_requests.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    estimate_amount = Column(Numeric(12, 2), nullable=False)
    decision = Column(
        Enum(
            EstimateDecisionType,
            name="estimate_decision_type",
            values_callable=lambda x: [e.value for e in x],
        ),
        nullable=False,
    )
    decided_by_user_id = Column(
        GUID,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    decided_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
        index=True,
    )
    communication_method = Column(String(50), nullable=True)
    notes = Column(Text, nullable=True)

    __table_args__ = (
        CheckConstraint("estimate_amount >= 0", name="ck_estimate_approval_history_amount_non_negative"),
    )

    # Relationships
    service_request = relationship("ServiceRequest", back_populates="estimate_approval_history")
    decided_by_user = relationship(
        "User",
        back_populates="estimate_approval_decisions",
        foreign_keys=[decided_by_user_id],
    )


class PaymentTransaction(Base):
    __tablename__ = "payment_transactions"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    service_request_id = Column(
        GUID,
        ForeignKey("service_requests.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    amount = Column(Numeric(12, 2), nullable=False)
    transaction_type = Column(
        Enum(
            PaymentTransactionType,
            name="payment_transaction_type",
            values_callable=lambda x: [e.value for e in x],
        ),
        default=PaymentTransactionType.PAYMENT,
        server_default="payment",
        nullable=False,
        index=True,
    )
    payment_method = Column(
        Enum(
            PaymentMethod,
            name="payment_method",
            values_callable=lambda x: [e.value for e in x],
        ),
        nullable=True,
    )
    reference_number = Column(String(100), nullable=True)
    received_by_user_id = Column(
        GUID,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    received_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
        index=True,
    )
    notes = Column(Text, nullable=True)

    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_payment_transactions_amount_positive"),
        CheckConstraint(
            "(transaction_type != 'payment' AND transaction_type != 'refund') OR payment_method IS NOT NULL",
            name="ck_payment_transactions_method_required",
        ),
        CheckConstraint(
            "transaction_type != 'waiver' OR (notes IS NOT NULL AND length(trim(notes)) > 0)",
            name="ck_payment_transactions_waiver_notes_required",
        ),
    )

    # Relationships
    service_request = relationship("ServiceRequest", back_populates="payment_transactions")
    received_by_user = relationship(
        "User",
        back_populates="payment_transactions_received",
        foreign_keys=[received_by_user_id],
    )
