import uuid
from datetime import datetime, timezone
from typing import Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload, selectinload

from app.api.deps import RoleChecker
from app.core.database import get_db
from app.models import (
    Customer,
    EstimateApprovalStatus,
    ServiceRequest,
    ServiceRequestStatus,
    ServiceRequestUrgency,
    ServiceStatusHistory,
    TechnicianAssignment,
    User,
    UserRole,
)
from app.schemas import (
    TechnicianDiagnosisEstimateRequest,
    TechnicianJobDetailResponse,
    TechnicianJobItemResponse,
    TechnicianWorkUpdateRequest,
)

router = APIRouter()

# Strictly technician-only access
technician_only = RoleChecker([UserRole.TECHNICIAN])

# State machine: simplified workshop & delivery transitions for technicians
SIMPLIFIED_WORKSHOP_STATUSES = {
    ServiceRequestStatus.DIAGNOSING,
    ServiceRequestStatus.REPAIRING,
    ServiceRequestStatus.READY_FOR_DELIVERY,
    ServiceRequestStatus.DELIVERED,
}

TECHNICIAN_ALLOWED_TRANSITIONS: dict[ServiceRequestStatus, set[ServiceRequestStatus]] = {
    ServiceRequestStatus.RECEIVED: SIMPLIFIED_WORKSHOP_STATUSES,
    ServiceRequestStatus.DIAGNOSING: SIMPLIFIED_WORKSHOP_STATUSES | {ServiceRequestStatus.WAITING_PARTS},
    ServiceRequestStatus.ESTIMATED: SIMPLIFIED_WORKSHOP_STATUSES | {ServiceRequestStatus.WAITING_PARTS},
    ServiceRequestStatus.APPROVED: SIMPLIFIED_WORKSHOP_STATUSES | {ServiceRequestStatus.WAITING_PARTS},
    ServiceRequestStatus.REPAIRING: SIMPLIFIED_WORKSHOP_STATUSES | {ServiceRequestStatus.WAITING_PARTS, ServiceRequestStatus.TESTING},
    ServiceRequestStatus.WAITING_PARTS: SIMPLIFIED_WORKSHOP_STATUSES,
    ServiceRequestStatus.TESTING: SIMPLIFIED_WORKSHOP_STATUSES,
    ServiceRequestStatus.READY_FOR_DELIVERY: {
        ServiceRequestStatus.REPAIRING,
        ServiceRequestStatus.DELIVERED,
    },
}

REPAIR_PROGRESSION_STATUSES = {
    ServiceRequestStatus.REPAIRING,
    ServiceRequestStatus.WAITING_PARTS,
    ServiceRequestStatus.TESTING,
}

OFFICE_ONLY_TERMINAL_STATUSES = {
    ServiceRequestStatus.CANCELLED,
}


@router.get(
    "/jobs/",
    response_model=List[TechnicianJobItemResponse],
    summary="Get assigned technician jobs queue",
    description="Retrieve service jobs assigned strictly to the authenticated technician with search, filters, and stable ordering.",
)
def get_technician_jobs(
    status: Optional[ServiceRequestStatus] = Query(None, description="Filter by repair status"),
    urgency: Optional[ServiceRequestUrgency] = Query(None, description="Filter by urgency"),
    search: Optional[str] = Query(None, description="Search by Service ID or machine brand/model"),
    skip: Optional[int] = Query(None, ge=0, description="Pagination skip offset"),
    offset: int = Query(0, ge=0, description="Pagination offset"),
    limit: int = Query(20, ge=1, le=100, description="Page limit"),
    db: Session = Depends(get_db),
    current_user: User = Depends(technician_only),
) -> Any:
    """
    List jobs assigned to the logged-in technician or currently unassigned.
    
    Security:
    - Never returns jobs assigned to another technician.
    - Deterministic sorting: newest first.
    - Excludes financial and payment details.
    """
    query = (
        db.query(ServiceRequest)
        .join(Customer, ServiceRequest.customer_id == Customer.id)
        .options(joinedload(ServiceRequest.customer))
        .filter(
            or_(
                ServiceRequest.assigned_technician_id == current_user.id,
                ServiceRequest.assigned_technician_id.is_(None),
            )
        )
    )

    if status:
        query = query.filter(ServiceRequest.status == status)
    if urgency:
        query = query.filter(ServiceRequest.urgency == urgency)
    if search:
        s = f"%{search.strip()}%"
        query = query.filter(
            or_(
                ServiceRequest.service_number.ilike(s),
                ServiceRequest.machine_brand.ilike(s),
                ServiceRequest.machine_model.ilike(s),
            )
        )

    # Stable deterministic sorting: newest first, tie-break by ID
    query = query.order_by(ServiceRequest.created_at.desc(), ServiceRequest.id.desc())

    effective_offset = skip if skip is not None else offset
    records = query.offset(effective_offset).limit(limit).all()

    return [
        TechnicianJobItemResponse(
            id=sr.id,
            service_number=sr.service_number,
            customer_name=sr.customer.full_name if sr.customer else "Unknown Customer",
            machine_brand=sr.machine_brand,
            machine_model=sr.machine_model,
            machine_category=sr.machine_category,
            reported_problem=sr.reported_problem,
            machine_serial_number=sr.machine_serial_number,
            urgency=sr.urgency,
            status=sr.status,
            is_assigned_to_me=(sr.assigned_technician_id == current_user.id),
            created_at=sr.created_at,
            updated_at=sr.updated_at,
        )
        for sr in records
    ]


@router.post(
    "/jobs/{service_request_id}/claim",
    response_model=TechnicianJobItemResponse,
    summary="Claim an unassigned job for the authenticated technician",
    description="Atomically assigns an unassigned service request to the authenticated technician so no other technician can take it.",
)
def claim_technician_job(
    service_request_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(technician_only),
) -> Any:
    """
    Claim an unassigned service request for the logged-in technician.
    Returns 409 Conflict if another technician has already claimed or been assigned the job.
    """
    service_request = (
        db.query(ServiceRequest)
        .options(joinedload(ServiceRequest.customer))
        .filter(ServiceRequest.id == service_request_id)
        .with_for_update(of=ServiceRequest)
        .first()
    )

    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service job '{service_request_id}' not found.",
        )

    if service_request.assigned_technician_id is not None:
        if service_request.assigned_technician_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This job has already been taken by another technician.",
            )
    else:
        # Enforce one-technician, one-ongoing-job rule
        active_statuses = {
            ServiceRequestStatus.RECEIVED,
            ServiceRequestStatus.DIAGNOSING,
            ServiceRequestStatus.ESTIMATED,
            ServiceRequestStatus.APPROVED,
            ServiceRequestStatus.REPAIRING,
            ServiceRequestStatus.WAITING_PARTS,
            ServiceRequestStatus.TESTING,
        }
        existing_ongoing = (
            db.query(ServiceRequest)
            .filter(
                ServiceRequest.assigned_technician_id == current_user.id,
                ServiceRequest.status.in_(active_statuses),
                ServiceRequest.id != service_request.id,
            )
            .first()
        )
        if existing_ongoing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"You already have an ongoing job ({existing_ongoing.service_number}). Complete it before taking a new job.",
            )

        now = datetime.now(timezone.utc)
        service_request.assigned_technician_id = current_user.id
        service_request.updated_at = now
        db.add(
            TechnicianAssignment(
                service_request_id=service_request.id,
                technician_id=current_user.id,
                assigned_by_user_id=current_user.id,
                reassignment_reason="Claimed by technician from queue",
                assigned_at=now,
            )
        )
        db.commit()
        db.refresh(service_request)

    return TechnicianJobItemResponse(
        id=service_request.id,
        service_number=service_request.service_number,
        customer_name=service_request.customer.full_name if service_request.customer else "Unknown Customer",
        machine_brand=service_request.machine_brand,
        machine_model=service_request.machine_model,
        machine_category=service_request.machine_category,
        reported_problem=service_request.reported_problem,
        machine_serial_number=service_request.machine_serial_number,
        urgency=service_request.urgency,
        status=service_request.status,
        is_assigned_to_me=True,
        created_at=service_request.created_at,
        updated_at=service_request.updated_at,
    )


@router.get(
    "/jobs/{service_request_id}",
    response_model=TechnicianJobDetailResponse,
    summary="Get assigned technician job details",
    description="Retrieve comprehensive details for a specific job assigned to the authenticated technician.",
)
def get_technician_job_detail(
    service_request_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(technician_only),
) -> Any:
    """
    Retrieve job details for a job assigned to the logged-in technician.
    
    Returns 404 if the job does not exist or is not assigned to this technician.
    Excludes financial/payment information and tracking token hash.
    """
    service_request = (
        db.query(ServiceRequest)
        .options(
            joinedload(ServiceRequest.customer),
            selectinload(ServiceRequest.status_history).joinedload(ServiceStatusHistory.changed_by_user),
        )
        .filter(
            ServiceRequest.id == service_request_id,
            ServiceRequest.assigned_technician_id == current_user.id,
        )
        .first()
    )

    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service job '{service_request_id}' not found.",
        )

    return service_request


@router.post(
    "/jobs/{service_request_id}/diagnosis-estimate",
    response_model=TechnicianJobDetailResponse,
    summary="Submit technician diagnosis, parts, and estimate amount",
    description="Submits diagnosis findings, required parts, and estimated repair cost, moving the job to 'estimated' for office confirmation.",
)
def submit_technician_diagnosis_estimate(
    service_request_id: uuid.UUID,
    payload: TechnicianDiagnosisEstimateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(technician_only),
) -> Any:
    service_request = (
        db.query(ServiceRequest)
        .filter(
            ServiceRequest.id == service_request_id,
            ServiceRequest.assigned_technician_id == current_user.id,
        )
        .with_for_update(of=ServiceRequest)
        .options(
            joinedload(ServiceRequest.customer),
            selectinload(ServiceRequest.status_history).joinedload(ServiceStatusHistory.changed_by_user),
        )
        .first()
    )

    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service job '{service_request_id}' not found.",
        )

    if service_request.status not in {ServiceRequestStatus.RECEIVED, ServiceRequestStatus.DIAGNOSING}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Diagnosis estimate can only be submitted when job is received or diagnosing (current: {service_request.status.value}).",
        )

    old_status = service_request.status
    now = datetime.now(timezone.utc)
    diag_note = f"[Diagnosis] {payload.diagnosis_notes.strip()}"

    service_request.status = ServiceRequestStatus.ESTIMATED
    service_request.estimated_cost = payload.estimated_cost
    service_request.estimate_approval_status = EstimateApprovalStatus.PENDING
    service_request.technician_notes = diag_note
    if payload.required_parts is not None:
        service_request.required_parts = payload.required_parts
    service_request.updated_at = now

    db.add(
        ServiceStatusHistory(
            service_request_id=service_request.id,
            from_status=old_status,
            to_status=ServiceRequestStatus.ESTIMATED,
            changed_by_user_id=current_user.id,
            internal_notes=f"{diag_note} | Estimate: ₹{payload.estimated_cost}",
            customer_visible_notes=None,
            created_at=now,
        )
    )

    try:
        db.commit()
        db.refresh(service_request)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save diagnosis and estimate.",
        ) from exc

    return service_request


@router.patch(
    "/jobs/{service_request_id}/work-update",
    response_model=TechnicianJobDetailResponse,
    summary="Update technician diagnosis, repair notes, required parts, or status",
    description="Allow authenticated technician to log repair progress and transition status according to workshop state rules.",
)
def update_technician_work(
    service_request_id: uuid.UUID,
    update_in: TechnicianWorkUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(technician_only),
) -> Any:
    """
    Update repair notes, diagnosis, parts required, customer updates, and repair status.
    
    Rules:
    - Enforces valid status transitions for technicians.
    - Prohibits ready_for_delivery, delivered, cancelled, payment changes, and reassignments.
    - Atomically creates an immutable ServiceStatusHistory entry ONLY when status changes.
    - Rejects empty/meaningless update requests.
    """
    # 1. Prohibit unauthorized field changes
    if any(
        getattr(update_in, forbidden) is not None
        for forbidden in ("customer_progress_update", "payment_status", "estimated_cost", "final_charges", "assigned_technician_id")
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Technicians are not authorized to publish customer updates, modify payment status, financial estimates, or job assignments.",
        )

    # 2. Reject empty or meaningless updates
    has_notes = bool(update_in.technician_notes and update_in.technician_notes.strip())
    has_diag = bool(update_in.diagnosis_notes and update_in.diagnosis_notes.strip())
    has_parts = update_in.required_parts is not None and update_in.required_parts != [] and update_in.required_parts != {}
    has_status = update_in.status is not None

    if not any([has_notes, has_diag, has_parts, has_status]):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one valid field (notes, diagnosis, required parts, or status) must be provided.",
        )

    # 3. Retrieve service request verifying strict ownership with row-level lock
    service_request = (
        db.query(ServiceRequest)
        .filter(
            ServiceRequest.id == service_request_id,
            ServiceRequest.assigned_technician_id == current_user.id,
        )
        .with_for_update(of=ServiceRequest)
        .options(
            joinedload(ServiceRequest.customer),
            selectinload(ServiceRequest.status_history).joinedload(ServiceStatusHistory.changed_by_user),
        )
        .first()
    )

    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service job '{service_request_id}' not found.",
        )

    # 4. Handle Status Transitions
    if has_status and update_in.status != service_request.status:
        target_status = update_in.status
        current_status = service_request.status

        # Technicians cannot mark ready for delivery, delivered, or cancelled
        if target_status in OFFICE_ONLY_TERMINAL_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Technicians are not authorized to transition jobs to '{target_status.value}'. This action is reserved for office administration.",
            )

        # Validate against allowed transitions
        allowed = TECHNICIAN_ALLOWED_TRANSITIONS.get(current_status, set())
        if target_status not in allowed:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid status transition from '{current_status.value}' to '{target_status.value}' for technician role.",
            )

        # Explicitly enforce estimate approval status before repair progression
        if target_status in REPAIR_PROGRESSION_STATUSES:
            if service_request.estimate_approval_status == EstimateApprovalStatus.REJECTED:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Repair progression is blocked because the customer rejected the repair estimate.",
                )

            estimate_required = (
                current_status in {ServiceRequestStatus.ESTIMATED, ServiceRequestStatus.APPROVED}
                or service_request.estimated_cost is not None
            )
            if estimate_required and service_request.estimate_approval_status != EstimateApprovalStatus.APPROVED:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Customer approval of the repair estimate is required before proceeding with repair.",
                )

        old_status = current_status
        service_request.status = target_status

        # Create immutable status history record
        history_entry = ServiceStatusHistory(
            service_request_id=service_request.id,
            from_status=old_status,
            to_status=target_status,
            changed_by_user_id=current_user.id,
            internal_notes=(
                update_in.technician_notes.strip()
                if has_notes
                else (update_in.diagnosis_notes.strip() if has_diag else f"Technician updated status to {target_status.value}")
            ),
            customer_visible_notes=None,
            created_at=datetime.now(timezone.utc),
        )
        db.add(history_entry)

    # 5. Update Notes & Diagnosis
    if has_notes and has_diag:
        service_request.technician_notes = f"{update_in.technician_notes.strip()}\n[Diagnosis] {update_in.diagnosis_notes.strip()}"
    elif has_notes:
        service_request.technician_notes = update_in.technician_notes.strip()
    elif has_diag:
        diag_text = f"[Diagnosis] {update_in.diagnosis_notes.strip()}"
        if service_request.technician_notes:
            service_request.technician_notes = f"{service_request.technician_notes}\n{diag_text}"
        else:
            service_request.technician_notes = diag_text

    # 6. Update Required Parts
    if has_parts:
        service_request.required_parts = update_in.required_parts

    service_request.updated_at = datetime.now(timezone.utc)

    # 7. Atomic Transaction Commit
    try:
        db.commit()
        db.refresh(service_request)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to commit technician work update.",
        ) from exc

    return service_request


@router.post(
    "/jobs/{service_request_id}/diagnosis-estimate",
    response_model=TechnicianJobDetailResponse,
    summary="Submit technician diagnosis, parts, and estimate amount",
    description="Submits diagnosis findings, required parts, and estimated repair cost, moving the job to 'estimated' for office confirmation.",
)
def submit_technician_diagnosis_estimate(
    service_request_id: uuid.UUID,
    payload: TechnicianDiagnosisEstimateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(technician_only),
) -> Any:
    service_request = (
        db.query(ServiceRequest)
        .filter(
            ServiceRequest.id == service_request_id,
            ServiceRequest.assigned_technician_id == current_user.id,
        )
        .with_for_update(of=ServiceRequest)
        .options(
            joinedload(ServiceRequest.customer),
            selectinload(ServiceRequest.status_history).joinedload(ServiceStatusHistory.changed_by_user),
        )
        .first()
    )

    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service job '{service_request_id}' not found.",
        )

    if service_request.status not in {ServiceRequestStatus.RECEIVED, ServiceRequestStatus.DIAGNOSING}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Diagnosis estimate can only be submitted when job is received or diagnosing (current: {service_request.status.value}).",
        )

    old_status = service_request.status
    now = datetime.now(timezone.utc)
    diag_note = f"[Diagnosis] {payload.diagnosis_notes.strip()}"

    service_request.status = ServiceRequestStatus.ESTIMATED
    service_request.estimated_cost = payload.estimated_cost
    service_request.estimate_approval_status = EstimateApprovalStatus.PENDING
    service_request.technician_notes = diag_note
    if payload.required_parts is not None:
        service_request.required_parts = payload.required_parts
    service_request.updated_at = now

    db.add(
        ServiceStatusHistory(
            service_request_id=service_request.id,
            from_status=old_status,
            to_status=ServiceRequestStatus.ESTIMATED,
            changed_by_user_id=current_user.id,
            internal_notes=f"{diag_note} | Estimate: ₹{payload.estimated_cost}",
            customer_visible_notes=None,
            created_at=now,
        )
    )

    try:
        db.commit()
        db.refresh(service_request)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save diagnosis and estimate.",
        ) from exc

    return service_request
