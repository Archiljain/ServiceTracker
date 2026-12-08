import uuid
from datetime import date, datetime, time, timezone
from typing import Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, func, or_
from sqlalchemy.orm import Session, joinedload, selectinload

from app.api.deps import RoleChecker
from app.core.database import get_db
from app.core.security import generate_tracking_token
from app.core.service_number import generate_service_number
from app.models import (
    Branch,
    Customer,
    PaymentStatus,
    ServiceRequest,
    ServiceRequestStatus,
    ServiceRequestUrgency,
    ServiceStatusHistory,
    TechnicianAssignment,
    User,
    UserRole,
)
from app.schemas import (
    ServiceRequestCreate,
    ServiceRequestCreateResponse,
    ServiceRequestDetailResponse,
    ServiceRequestResponse,
)

router = APIRouter()

# Office staff and administrators have access to service request registration & listing
office_or_admin = RoleChecker([UserRole.ADMIN, UserRole.OFFICE])


@router.post(
    "/",
    response_model=ServiceRequestCreateResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new service intake request",
    description="Intake registration for customer machines. Generates unique Service ID and returns one-time tracking token.",
)
def create_service_request(
    request_in: ServiceRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(office_or_admin),
) -> Any:
    """
    Register a new machine intake request.
    
    - Validates customer and branch existence.
    - Concurrency-safe Service ID generation (SR-YYYY-NNNN).
    - Generates high-entropy public tracking token, storing ONLY its SHA-256 hash.
    - Sets initial status to 'received' and payment_status to 'pending'.
    - Commits ServiceRequest and initial ServiceStatusHistory in a single atomic transaction.
    - Returns the raw tracking token once in the creation response.
    """
    # 1. Validate customer existence
    customer = db.query(Customer).filter(Customer.id == request_in.customer_id).first()
    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Customer with ID '{request_in.customer_id}' does not exist.",
        )

    # 2. Validate branch existence if specified
    if request_in.branch_id:
        branch = db.query(Branch).filter(Branch.id == request_in.branch_id).first()
        if not branch:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Branch with ID '{request_in.branch_id}' does not exist.",
            )

    # 2b. Validate assigned technician if specified
    assigned_technician = None
    if request_in.assigned_technician_id:
        assigned_technician = db.query(User).filter(User.id == request_in.assigned_technician_id).first()
        if not assigned_technician:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Technician with ID '{request_in.assigned_technician_id}' not found.",
            )
        if assigned_technician.role != UserRole.TECHNICIAN:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"User '{assigned_technician.full_name}' does not have the technician role.",
            )
        if not assigned_technician.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot assign job to inactive technician '{assigned_technician.full_name}'.",
            )

    try:
        # 3. Generate concurrency-safe sequential service number
        service_number = generate_service_number(db)

        # 4. Generate public tracking token and hash
        raw_tracking_token, tracking_token_hash = generate_tracking_token()

        # 5. Build service request instance
        service_request = ServiceRequest(
            service_number=service_number,
            customer_id=customer.id,
            machine_brand=request_in.machine_brand.strip(),
            machine_model=request_in.machine_model.strip(),
            machine_category=request_in.machine_category.strip(),
            machine_serial_number=request_in.machine_serial_number.strip() if request_in.machine_serial_number else None,
            reported_problem=request_in.reported_problem.strip(),
            accessories_received=request_in.accessories_received.strip() if request_in.accessories_received else None,
            condition_notes=request_in.condition_notes.strip() if request_in.condition_notes else None,
            status=ServiceRequestStatus.RECEIVED,
            payment_status=PaymentStatus.PENDING,
            urgency=request_in.urgency,
            branch_id=request_in.branch_id,
            assigned_technician_id=assigned_technician.id if assigned_technician else None,
            tracking_token_hash=tracking_token_hash,
            registered_by=current_user.id,
        )
        db.add(service_request)
        db.flush()  # populate service_request.id

        # 6. Build initial status history record
        initial_history = ServiceStatusHistory(
            service_request_id=service_request.id,
            from_status=None,
            to_status=ServiceRequestStatus.RECEIVED,
            changed_by_user_id=current_user.id,
            internal_notes="Initial intake registration",
            customer_visible_notes="Machine received at service center",
        )
        db.add(initial_history)

        if assigned_technician:
            db.add(
                TechnicianAssignment(
                    service_request_id=service_request.id,
                    technician_id=assigned_technician.id,
                    assigned_by_user_id=current_user.id,
                    reassignment_reason="Assigned during intake registration",
                    assigned_at=datetime.now(timezone.utc),
                )
            )

        # 7. Atomic transaction commit
        db.commit()
        db.refresh(service_request)

    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to register service request intake. Please try again.",
        ) from exc

    # Attach transient raw tracking token to instance for creation response
    setattr(service_request, "tracking_token", raw_tracking_token)
    return ServiceRequestCreateResponse.model_validate(service_request)


@router.get(
    "/",
    response_model=List[ServiceRequestResponse],
    summary="List and filter service requests",
    description="List service requests with rich multi-field filters, search, and pagination. Office or Admin only.",
)
def list_service_requests(
    search: Optional[str] = Query(None, description="Search across Service ID, customer name, mobile number, or company"),
    service_number: Optional[str] = Query(None, description="Filter by Service ID"),
    customer_name: Optional[str] = Query(None, description="Filter by customer full name"),
    customer_phone: Optional[str] = Query(None, description="Filter by customer phone number"),
    status: Optional[ServiceRequestStatus] = Query(None, description="Filter by repair status"),
    payment_status: Optional[PaymentStatus] = Query(None, description="Filter by payment status"),
    urgency: Optional[ServiceRequestUrgency] = Query(None, description="Filter by urgency"),
    machine_brand: Optional[str] = Query(None, description="Filter by machine brand"),
    assigned_technician_id: Optional[uuid.UUID] = Query(None, description="Filter by assigned technician"),
    start_date: Optional[date] = Query(None, description="Filter requests created on or after date (YYYY-MM-DD)"),
    end_date: Optional[date] = Query(None, description="Filter requests created on or before date (YYYY-MM-DD)"),
    skip: Optional[int] = Query(None, ge=0, description="Pagination skip (alias for offset)"),
    offset: int = Query(0, ge=0, description="Pagination offset"),
    limit: int = Query(20, ge=1, le=100, description="Maximum number of records to return"),
    db: Session = Depends(get_db),
    _: User = Depends(office_or_admin),
) -> Any:
    """
    Search and filter service requests with eager loaded customer details and stable sorting.
    """
    query = (
        db.query(ServiceRequest)
        .join(Customer, ServiceRequest.customer_id == Customer.id)
        .options(
            joinedload(ServiceRequest.customer),
            joinedload(ServiceRequest.assigned_technician),
        )
    )

    if search:
        s = f"%{search.strip()}%"
        query = query.filter(
            or_(
                ServiceRequest.service_number.ilike(s),
                Customer.full_name.ilike(s),
                Customer.mobile_number.ilike(s),
                Customer.company_name.ilike(s),
                ServiceRequest.machine_brand.ilike(s),
                ServiceRequest.machine_model.ilike(s),
                ServiceRequest.machine_serial_number.ilike(s),
            )
        )
    if service_number:
        query = query.filter(ServiceRequest.service_number.ilike(f"%{service_number.strip()}%"))
    if customer_name:
        query = query.filter(Customer.full_name.ilike(f"%{customer_name.strip()}%"))
    if customer_phone:
        query = query.filter(Customer.mobile_number.ilike(f"%{customer_phone.strip()}%"))
    if status:
        query = query.filter(ServiceRequest.status == status)
    if payment_status:
        query = query.filter(ServiceRequest.payment_status == payment_status)
    if urgency:
        query = query.filter(ServiceRequest.urgency == urgency)
    if machine_brand:
        query = query.filter(ServiceRequest.machine_brand.ilike(f"%{machine_brand.strip()}%"))
    if assigned_technician_id:
        query = query.filter(ServiceRequest.assigned_technician_id == assigned_technician_id)
    if start_date:
        start_dt = datetime.combine(start_date, time.min).replace(tzinfo=timezone.utc)
        query = query.filter(ServiceRequest.created_at >= start_dt)
    if end_date:
        end_dt = datetime.combine(end_date, time.max).replace(tzinfo=timezone.utc)
        query = query.filter(ServiceRequest.created_at <= end_dt)

    # Stable deterministic sorting: newest first, tie-break by ID
    query = query.order_by(ServiceRequest.created_at.desc(), ServiceRequest.id.desc())

    effective_offset = skip if skip is not None else offset
    return query.offset(effective_offset).limit(limit).all()


@router.get(
    "/metrics",
    summary="Get aggregated service request metrics",
    description="Calculate reliable pipeline statistics across the database with optional filter parameters. Office or Admin only.",
)
def get_service_request_metrics(
    search: Optional[str] = Query(None, description="Search filter"),
    service_number: Optional[str] = Query(None, description="Filter by Service ID"),
    customer_name: Optional[str] = Query(None, description="Filter by customer full name"),
    customer_phone: Optional[str] = Query(None, description="Filter by customer phone number"),
    status: Optional[ServiceRequestStatus] = Query(None, description="Filter by repair status"),
    payment_status: Optional[PaymentStatus] = Query(None, description="Filter by payment status"),
    urgency: Optional[ServiceRequestUrgency] = Query(None, description="Filter by urgency"),
    machine_brand: Optional[str] = Query(None, description="Filter by machine brand"),
    assigned_technician_id: Optional[uuid.UUID] = Query(None, description="Filter by assigned technician"),
    start_date: Optional[date] = Query(None, description="Filter requests created on or after date (YYYY-MM-DD)"),
    end_date: Optional[date] = Query(None, description="Filter requests created on or before date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
    _: User = Depends(office_or_admin),
) -> Any:
    """
    Calculate reliable aggregate statistics directly from the database matching the provided filters.
    Eliminates client-side pagination bias.
    """
    query = (
        db.query(ServiceRequest)
        .join(Customer, ServiceRequest.customer_id == Customer.id)
    )

    if search:
        s = f"%{search.strip()}%"
        query = query.filter(
            or_(
                ServiceRequest.service_number.ilike(s),
                Customer.full_name.ilike(s),
                Customer.mobile_number.ilike(s),
                Customer.company_name.ilike(s),
                ServiceRequest.machine_brand.ilike(s),
                ServiceRequest.machine_model.ilike(s),
                ServiceRequest.machine_serial_number.ilike(s),
            )
        )
    if service_number:
        query = query.filter(ServiceRequest.service_number.ilike(f"%{service_number.strip()}%"))
    if customer_name:
        query = query.filter(Customer.full_name.ilike(f"%{customer_name.strip()}%"))
    if customer_phone:
        query = query.filter(Customer.mobile_number.ilike(f"%{customer_phone.strip()}%"))
    if status:
        query = query.filter(ServiceRequest.status == status)
    if payment_status:
        query = query.filter(ServiceRequest.payment_status == payment_status)
    if urgency:
        query = query.filter(ServiceRequest.urgency == urgency)
    if machine_brand:
        query = query.filter(ServiceRequest.machine_brand.ilike(f"%{machine_brand.strip()}%"))
    if assigned_technician_id:
        query = query.filter(ServiceRequest.assigned_technician_id == assigned_technician_id)
    if start_date:
        start_dt = datetime.combine(start_date, time.min).replace(tzinfo=timezone.utc)
        query = query.filter(ServiceRequest.created_at >= start_dt)
    if end_date:
        end_dt = datetime.combine(end_date, time.max).replace(tzinfo=timezone.utc)
        query = query.filter(ServiceRequest.created_at <= end_dt)

    total_count = query.count()

    # Calculate pipeline aggregate categories in a single database pass
    stats = query.with_entities(
        func.sum(case((ServiceRequest.status.in_([ServiceRequestStatus.RECEIVED, ServiceRequestStatus.DIAGNOSING]), 1), else_=0)).label("in_diagnosis"),
        func.sum(case((ServiceRequest.status.in_([ServiceRequestStatus.REPAIRING, ServiceRequestStatus.WAITING_PARTS]), 1), else_=0)).label("under_repair"),
        func.sum(case((ServiceRequest.status.in_([ServiceRequestStatus.READY_FOR_DELIVERY, ServiceRequestStatus.DELIVERED]), 1), else_=0)).label("ready_or_delivered"),
        func.sum(case((ServiceRequest.status == ServiceRequestStatus.READY_FOR_DELIVERY, 1), else_=0)).label("ready_for_delivery"),
        func.sum(case((~ServiceRequest.status.in_([ServiceRequestStatus.DELIVERED, ServiceRequestStatus.CANCELLED]), 1), else_=0)).label("total_active"),
    ).first()

    return {
        "total": total_count,
        "total_active": int(stats.total_active or 0) if stats else 0,
        "in_diagnosis": int(stats.in_diagnosis or 0) if stats else 0,
        "under_repair": int(stats.under_repair or 0) if stats else 0,
        "ready_or_delivered": int(stats.ready_or_delivered or 0) if stats else 0,
        "ready_for_delivery": int(stats.ready_for_delivery or 0) if stats else 0,
    }


@router.get(
    "/{service_request_id}",
    response_model=ServiceRequestDetailResponse,
    summary="Get service request full details",
    description="Retrieve comprehensive details including customer, machine, status history, and financial estimates.",
)
def get_service_request(
    service_request_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(office_or_admin),
) -> Any:
    """
    Retrieve service request detail with all relational context (history, technician, branch, customer).
    Never exposes tracking_token_hash.
    """
    service_request = (
        db.query(ServiceRequest)
        .options(
            joinedload(ServiceRequest.customer),
            joinedload(ServiceRequest.assigned_technician),
            joinedload(ServiceRequest.registered_by_user),
            joinedload(ServiceRequest.branch),
            selectinload(ServiceRequest.status_history).joinedload(ServiceStatusHistory.changed_by_user),
        )
        .filter(ServiceRequest.id == service_request_id)
        .first()
    )
    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service request with ID '{service_request_id}' was not found.",
        )
    return service_request
