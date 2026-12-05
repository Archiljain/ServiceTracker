import uuid
from typing import Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.api.deps import RoleChecker
from app.core.database import get_db
from app.models import Customer, CustomerType, User, UserRole
from app.schemas import CustomerCreate, CustomerResponse, CustomerUpdate

router = APIRouter()

# Office staff and administrators have access to customer management
office_or_admin = RoleChecker([UserRole.ADMIN, UserRole.OFFICE])


@router.post(
    "/",
    response_model=CustomerResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new customer",
    description="Creates a new customer profile. Requires Office or Admin role.",
)
def create_customer(
    customer_in: CustomerCreate,
    db: Session = Depends(get_db),
    _: User = Depends(office_or_admin),
) -> Any:
    """
    Create a new customer profile.
    
    - Validates name and mobile number.
    - Enforces company name requirement for business customers.
    - Prevents accidental duplicates (same mobile number + same full name).
    """
    normalized_mobile = customer_in.mobile_number.strip()
    normalized_name = customer_in.full_name.strip()

    # Accidental duplicate check: identical mobile and case-insensitive name
    existing_duplicate = (
        db.query(Customer)
        .filter(
            Customer.mobile_number == normalized_mobile,
            func.lower(Customer.full_name) == normalized_name.lower(),
        )
        .first()
    )
    if existing_duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Customer '{existing_duplicate.full_name}' with mobile number '{existing_duplicate.mobile_number}' is already registered.",
        )

    db_customer = Customer(
        full_name=normalized_name,
        mobile_number=normalized_mobile,
        email=str(customer_in.email).lower() if customer_in.email else None,
        company_name=customer_in.company_name.strip() if customer_in.company_name else None,
        customer_type=customer_in.customer_type,
    )
    db.add(db_customer)
    db.commit()
    db.refresh(db_customer)
    return db_customer


@router.get(
    "/",
    response_model=List[CustomerResponse],
    summary="Search and list customers",
    description="List or search customers by name, mobile number, or company name with stable pagination.",
)
def list_customers(
    search: Optional[str] = Query(None, description="Search across full name, mobile number, or company name"),
    name: Optional[str] = Query(None, description="Filter by customer full name"),
    mobile: Optional[str] = Query(None, description="Filter by mobile number"),
    company_name: Optional[str] = Query(None, description="Filter by company name"),
    customer_type: Optional[CustomerType] = Query(None, description="Filter by customer type (individual/business)"),
    skip: Optional[int] = Query(None, ge=0, description="Pagination skip (alias for offset)"),
    offset: int = Query(0, ge=0, description="Pagination offset"),
    limit: int = Query(20, ge=1, le=100, description="Maximum number of records to return"),
    db: Session = Depends(get_db),
    _: User = Depends(office_or_admin),
) -> Any:
    """
    List customers with flexible filtering, search, and stable pagination.
    """
    query = db.query(Customer)

    if search:
        s = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Customer.full_name.ilike(s),
                Customer.mobile_number.ilike(s),
                Customer.company_name.ilike(s),
            )
        )
    if name:
        query = query.filter(Customer.full_name.ilike(f"%{name.strip()}%"))
    if mobile:
        query = query.filter(Customer.mobile_number.ilike(f"%{mobile.strip()}%"))
    if company_name:
        query = query.filter(Customer.company_name.ilike(f"%{company_name.strip()}%"))
    if customer_type:
        query = query.filter(Customer.customer_type == customer_type)

    # Stable deterministic sorting: newest first, tie-break by ID
    query = query.order_by(Customer.created_at.desc(), Customer.id.desc())

    effective_offset = skip if skip is not None else offset
    return query.offset(effective_offset).limit(limit).all()


@router.get(
    "/{customer_id}",
    response_model=CustomerResponse,
    summary="Get customer details",
    description="Retrieve full details for a specific customer. Returns 404 if not found.",
)
def get_customer(
    customer_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(office_or_admin),
) -> Any:
    """
    Retrieve customer by ID.
    """
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Customer with ID '{customer_id}' was not found.",
        )
    return customer


@router.patch(
    "/{customer_id}",
    response_model=CustomerResponse,
    summary="Update customer profile",
    description="Update an existing customer's contact and profile details. Requires Office or Admin role.",
)
def update_customer(
    customer_id: uuid.UUID,
    customer_in: CustomerUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(office_or_admin),
) -> Any:
    """
    Update customer profile details.
    
    - Prohibits updates to primary keys and system timestamps.
    - Validates company name requirement if customer type is or becomes business.
    """
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Customer with ID '{customer_id}' was not found.",
        )

    # Determine resulting customer type & company name after patch
    target_type = customer_in.customer_type if customer_in.customer_type is not None else customer.customer_type
    target_company = (
        customer_in.company_name.strip()
        if customer_in.company_name is not None
        else (customer.company_name or "")
    )

    if target_type == CustomerType.BUSINESS and not target_company:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Company name is required for business customers.",
        )

    update_data = customer_in.model_dump(exclude_unset=True)

    # Prohibit arbitrary changes to system fields
    for forbidden in ("id", "created_at", "updated_at"):
        update_data.pop(forbidden, None)

    for field, val in update_data.items():
        if field == "email" and val:
            setattr(customer, field, str(val).lower())
        elif field in ("full_name", "mobile_number", "company_name") and val:
            setattr(customer, field, val.strip())
        elif hasattr(customer, field):
            setattr(customer, field, val)

    db.commit()
    db.refresh(customer)
    return customer
