from datetime import datetime
from typing import Optional, List
import uuid
from pydantic import BaseModel, EmailStr, ConfigDict, Field
from app.models import UserRole, ServiceRequestStatus, PaymentStatus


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


class CustomerCreate(CustomerBase):
    pass


class CustomerResponse(CustomerBase):
    id: uuid.UUID
    created_at: datetime
    updated_at: datetime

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
    branch_id: Optional[uuid.UUID] = None


class ServiceRequestCreate(ServiceRequestBase):
    customer_id: uuid.UUID


class ServiceRequestResponse(ServiceRequestBase):
    id: uuid.UUID
    service_number: str
    customer_id: uuid.UUID
    status: ServiceRequestStatus
    payment_status: PaymentStatus
    registered_by: uuid.UUID
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
