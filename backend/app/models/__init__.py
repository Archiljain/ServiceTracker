import enum
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, Text, Enum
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
    role = Column(Enum(UserRole, name="user_role", values_callable=lambda x: [e.value for e in x]), nullable=False, default=UserRole.OFFICE)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    service_requests_registered = relationship("ServiceRequest", back_populates="registered_by_user", foreign_keys="ServiceRequest.registered_by")


class Branch(Base):
    __tablename__ = "branches"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    branch_name = Column(String(255), nullable=False, index=True)
    address = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    service_requests = relationship("ServiceRequest", back_populates="branch")


class Customer(Base):
    __tablename__ = "customers"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    full_name = Column(String(255), nullable=False, index=True)
    mobile_number = Column(String(50), nullable=False, index=True)
    email = Column(String(255), nullable=True, index=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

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


class ServiceRequest(Base):
    __tablename__ = "service_requests"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    service_number = Column(String(50), unique=True, index=True, nullable=False)
    customer_id = Column(GUID, ForeignKey("customers.id", ondelete="RESTRICT"), nullable=False, index=True)
    
    # Machine Details
    machine_brand = Column(String(100), nullable=False, index=True)
    machine_model = Column(String(100), nullable=False, index=True)
    machine_category = Column(String(100), nullable=False)
    machine_serial_number = Column(String(100), nullable=True, index=True)  # Allowed to be optional & non-unique
    
    # Problem & Intake Details
    reported_problem = Column(Text, nullable=False)
    accessories_received = Column(Text, nullable=True)
    condition_notes = Column(Text, nullable=True)
    
    # Status
    status = Column(
        Enum(ServiceRequestStatus, name="service_request_status", values_callable=lambda x: [e.value for e in x]),
        default=ServiceRequestStatus.RECEIVED,
        nullable=False,
        index=True
    )
    payment_status = Column(
        Enum(PaymentStatus, name="payment_status", values_callable=lambda x: [e.value for e in x]),
        default=PaymentStatus.PENDING,
        nullable=False,
        index=True
    )
    
    # Foreign Keys
    registered_by = Column(GUID, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    branch_id = Column(GUID, ForeignKey("branches.id", ondelete="SET NULL"), nullable=True, index=True)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    customer = relationship("Customer", back_populates="service_requests")
    registered_by_user = relationship("User", back_populates="service_requests_registered", foreign_keys=[registered_by])
    branch = relationship("Branch", back_populates="service_requests")
