import uuid
from datetime import date, datetime, time, timezone
from decimal import Decimal
from typing import Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, or_
from sqlalchemy.orm import Session, joinedload, selectinload

from app.api.deps import RoleChecker
from app.core.database import get_db
from app.models import (
    Customer,
    EstimateApprovalHistory,
    EstimateApprovalStatus,
    EstimateDecisionType,
    PaymentMethod,
    PaymentStatus,
    PaymentTransaction,
    PaymentTransactionType,
    ServiceRequest,
    ServiceRequestStatus,
    ServiceRequestUrgency,
    ServiceStatusHistory,
    TechnicianAssignment,
    User,
    UserRole,
)
from app.schemas import (
    DeliveryRequest,
    EstimateApprovalHistoryResponse,
    EstimateDecisionRequest,
    EstimateDecisionResponse,
    EstimateUpdateRequest,
    OfficeCustomerUpdateRequest,
    OfficeVerificationRequest,
    PaymentSummaryResponse,
    PaymentTransactionCreate,
    PaymentTransactionResponse,
    PaymentWaiverCreate,
    ServiceRequestDetailResponse,
    ServiceRequestResponse,
    TechnicianAssignmentResponse,
    TechnicianAssignRequest,
    UserResponse,
)
from app.services.payment_ledger import (
    compute_ledger_summary,
    derive_payment_status,
    sync_payment_status,
)

router = APIRouter()

# Strictly Office staff and Administrators have access to office operations
office_or_admin = RoleChecker([UserRole.ADMIN, UserRole.OFFICE])


@router.get(
    "/queue",
    response_model=List[ServiceRequestResponse],
    summary="Office Service Requests Queue",
    description="Retrieve all service requests with full search, multi-field filters, and newest/oldest/urgency sorting.",
)
def get_office_queue(
    search: Optional[str] = Query(None, description="Search across Service ID, customer name, mobile, machine brand, model, serial"),
    status: Optional[ServiceRequestStatus] = Query(None, description="Filter by repair status"),
    urgency: Optional[ServiceRequestUrgency] = Query(None, description="Filter by urgency"),
    payment_status: Optional[PaymentStatus] = Query(None, description="Filter by payment status"),
    assigned_technician_id: Optional[uuid.UUID] = Query(None, description="Filter by assigned technician"),
    start_date: Optional[date] = Query(None, description="Filter requests created on or after date (YYYY-MM-DD)"),
    end_date: Optional[date] = Query(None, description="Filter requests created on or before date (YYYY-MM-DD)"),
    sort_by: str = Query("newest", pattern="^(newest|oldest|urgency)$", description="Sort order: newest, oldest, or urgency"),
    skip: Optional[int] = Query(None, ge=0, description="Pagination skip (alias for offset)"),
    offset: int = Query(0, ge=0, description="Pagination offset"),
    limit: int = Query(20, ge=1, le=100, description="Maximum number of records to return"),
    db: Session = Depends(get_db),
    _: User = Depends(office_or_admin),
) -> Any:
    """
    Office view of all service requests with comprehensive multi-field filtering and sorting.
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

    if status:
        query = query.filter(ServiceRequest.status == status)

    if urgency:
        query = query.filter(ServiceRequest.urgency == urgency)

    if payment_status:
        query = query.filter(ServiceRequest.payment_status == payment_status)

    if assigned_technician_id:
        query = query.filter(ServiceRequest.assigned_technician_id == assigned_technician_id)

    if start_date:
        start_dt = datetime.combine(start_date, time.min).replace(tzinfo=timezone.utc)
        query = query.filter(ServiceRequest.created_at >= start_dt)

    if end_date:
        end_dt = datetime.combine(end_date, time.max).replace(tzinfo=timezone.utc)
        query = query.filter(ServiceRequest.created_at <= end_dt)

    # Sorting
    if sort_by == "oldest":
        query = query.order_by(ServiceRequest.created_at.asc(), ServiceRequest.id.asc())
    elif sort_by == "urgency":
        urgency_priority = case(
            (ServiceRequest.urgency == ServiceRequestUrgency.URGENT, 1),
            (ServiceRequest.urgency == ServiceRequestUrgency.HIGH, 2),
            (ServiceRequest.urgency == ServiceRequestUrgency.NORMAL, 3),
            else_=4,
        )
        query = query.order_by(urgency_priority, ServiceRequest.created_at.desc(), ServiceRequest.id.desc())
    else:  # newest (default)
        query = query.order_by(ServiceRequest.created_at.desc(), ServiceRequest.id.desc())

    effective_offset = skip if skip is not None else offset
    return query.offset(effective_offset).limit(limit).all()


@router.get(
    "/technicians",
    response_model=List[UserResponse],
    summary="List active technicians for assignment",
    description="Retrieve all active technicians available for job assignment.",
)
def get_technicians(
    db: Session = Depends(get_db),
    _: User = Depends(office_or_admin),
) -> Any:
    """
    List all active users with the TECHNICIAN role.
    """
    return (
        db.query(User)
        .filter(
            User.role == UserRole.TECHNICIAN,
            User.is_active == True,
        )
        .order_by(User.full_name.asc())
        .all()
    )


@router.patch(
    "/requests/{service_request_id}/assign",
    response_model=ServiceRequestDetailResponse,
    summary="Assign or reassign technician",
    description="Assign a job to an active technician or reassign to a new technician.",
)
def assign_technician(
    service_request_id: uuid.UUID,
    assign_in: TechnicianAssignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(office_or_admin),
) -> Any:
    """
    Assign or reassign a technician to a service request.
    
    Validation:
    - Verifies technician exists, is active, and possesses the TECHNICIAN role.
    - Records an immutable TechnicianAssignment entry.
    """
    # Concurrency-safe row-level lock on ServiceRequest (FOR UPDATE OF service_requests)
    service_request = (
        db.query(ServiceRequest)
        .filter(ServiceRequest.id == service_request_id)
        .with_for_update(of=ServiceRequest)
        .options(
            joinedload(ServiceRequest.customer),
            joinedload(ServiceRequest.assigned_technician),
            joinedload(ServiceRequest.registered_by_user),
            joinedload(ServiceRequest.branch),
            selectinload(ServiceRequest.status_history).joinedload(ServiceStatusHistory.changed_by_user),
        )
        .first()
    )
    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service request '{service_request_id}' not found.",
        )

    # Validate technician user
    technician = db.query(User).filter(User.id == assign_in.technician_id).first()
    if not technician:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Technician with ID '{assign_in.technician_id}' not found.",
        )
    if technician.role != UserRole.TECHNICIAN:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"User '{technician.full_name}' does not have the technician role (current role: {technician.role.value}).",
        )
    if not technician.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot assign job to inactive technician '{technician.full_name}'.",
        )

    # Determine whether this is an initial assignment or a reassignment
    is_reassignment = service_request.assigned_technician_id is not None

    if is_reassignment:
        # Prevent redundant reassignment to the already assigned technician
        if service_request.assigned_technician_id == technician.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Technician '{technician.full_name}' is already assigned to this service request.",
            )

        # Enforce non-empty reassignment reason for changing technicians
        if not assign_in.reassignment_reason:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="A non-empty reassignment reason is required when reassigning a service request to a different technician.",
            )

    # Resolve recorded reason: for reassignment, strictly the validated reason; for initial, optional reason or internal notes
    recorded_reason = assign_in.reassignment_reason or (assign_in.internal_notes if not is_reassignment else None)

    try:
        # Record assignment history
        assignment_entry = TechnicianAssignment(
            service_request_id=service_request.id,
            technician_id=technician.id,
            assigned_by_user_id=current_user.id,
            reassignment_reason=recorded_reason,
            assigned_at=datetime.now(timezone.utc),
        )
        db.add(assignment_entry)

        # Update assignment
        service_request.assigned_technician_id = technician.id
        service_request.updated_at = datetime.now(timezone.utc)

        db.commit()
        db.refresh(service_request)
        return service_request
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update technician assignment. Please try again.",
        ) from exc


@router.get(
    "/requests/{service_request_id}/assignments",
    response_model=List[TechnicianAssignmentResponse],
    summary="Get technician assignment history",
    description="Retrieve chronological list of technician assignments and reassignments for a service request.",
)
def get_technician_assignments(
    service_request_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(office_or_admin),
) -> Any:
    """
    List assignment history for a service request.
    """
    service_request = db.query(ServiceRequest).filter(ServiceRequest.id == service_request_id).first()
    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service request '{service_request_id}' not found.",
        )

    assignments = (
        db.query(TechnicianAssignment)
        .options(
            joinedload(TechnicianAssignment.technician),
            joinedload(TechnicianAssignment.assigned_by_user),
        )
        .filter(TechnicianAssignment.service_request_id == service_request_id)
        .order_by(TechnicianAssignment.assigned_at.desc())
        .all()
    )

    return [
        TechnicianAssignmentResponse(
            id=a.id,
            service_request_id=a.service_request_id,
            technician_id=a.technician_id,
            technician_name=a.technician.full_name if a.technician else None,
            assigned_by_user_id=a.assigned_by_user_id,
            assigned_by_name=a.assigned_by_user.full_name if a.assigned_by_user else None,
            reassignment_reason=a.reassignment_reason,
            assigned_at=a.assigned_at,
        )
        for a in assignments
    ]


@router.patch(
    "/requests/{service_request_id}/estimate",
    response_model=ServiceRequestDetailResponse,
    summary="Add or update repair estimate",
    description="Record estimated cost and target completion date, optionally transitioning status to 'estimated'.",
)
def update_estimate(
    service_request_id: uuid.UUID,
    estimate_in: EstimateUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(office_or_admin),
) -> Any:
    """
    Record or update estimated repair costs and expected completion date.
    
    - Enforces non-negative monetary figures using Decimal.
    - If modified after approval, approval status is reset to 'pending' to require fresh customer approval.
    - Moves request to 'estimated' status if currently in 'received' or 'diagnosing'.
    - Records an immutable ServiceStatusHistory entry if status transitions.
    """
    service_request = (
        db.query(ServiceRequest)
        .filter(ServiceRequest.id == service_request_id)
        .with_for_update(of=ServiceRequest)
        .options(
            joinedload(ServiceRequest.customer),
            joinedload(ServiceRequest.assigned_technician),
            joinedload(ServiceRequest.registered_by_user),
            joinedload(ServiceRequest.branch),
            selectinload(ServiceRequest.status_history).joinedload(ServiceStatusHistory.changed_by_user),
        )
        .first()
    )
    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service request '{service_request_id}' not found.",
        )

    if service_request.status in (ServiceRequestStatus.DELIVERED, ServiceRequestStatus.CANCELLED):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot modify estimate for a service request in '{service_request.status.value}' status.",
        )

    now = datetime.now(timezone.utc)
    was_approved = service_request.estimate_approval_status == EstimateApprovalStatus.APPROVED

    # Invalidate prior approval upon estimate edit
    if was_approved:
        # 1. Record an immutable invalidation history record
        invalidation_entry = EstimateApprovalHistory(
            service_request_id=service_request.id,
            estimate_amount=service_request.estimated_cost or Decimal("0.00"),
            decision=EstimateDecisionType.INVALIDATED,
            decided_by_user_id=current_user.id,
            decided_at=now,
            communication_method=None,
            notes=f"Estimate changed from ₹{service_request.estimated_cost} to ₹{estimate_in.estimated_cost}. Prior customer approval invalidated.",
        )
        db.add(invalidation_entry)

        # 2. Reset approval state
        service_request.estimate_approval_status = EstimateApprovalStatus.PENDING
        service_request.estimate_approved_at = None
        service_request.estimate_approved_by_user_id = None
        service_request.estimate_approval_method = None
        service_request.estimate_approval_notes = None

    service_request.estimated_cost = estimate_in.estimated_cost
    if estimate_in.expected_completion_date:
        service_request.approved_completion_date = estimate_in.expected_completion_date
    if estimate_in.customer_notes:
        service_request.customer_progress_update = estimate_in.customer_notes

    service_request.updated_at = now

    # Optional status transition to ESTIMATED if in intake/diagnosis or re-estimated from approved
    if (
        estimate_in.transition_to_estimated
        and service_request.status in (
            ServiceRequestStatus.RECEIVED,
            ServiceRequestStatus.DIAGNOSING,
            ServiceRequestStatus.APPROVED,
        )
    ):
        old_status = service_request.status
        service_request.status = ServiceRequestStatus.ESTIMATED

        history = ServiceStatusHistory(
            service_request_id=service_request.id,
            from_status=old_status,
            to_status=ServiceRequestStatus.ESTIMATED,
            changed_by_user_id=current_user.id,
            internal_notes=estimate_in.internal_notes or f"Repair estimate updated: ₹{estimate_in.estimated_cost}",
            customer_visible_notes=estimate_in.customer_notes or "Repair estimate has been prepared.",
            created_at=now,
        )
        db.add(history)

    sync_payment_status(db, service_request)

    try:
        db.commit()
        db.refresh(service_request)
        return service_request
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update estimate. Please try again.",
        ) from exc


@router.post(
    "/requests/{service_request_id}/estimate-decision",
    response_model=EstimateDecisionResponse,
    summary="Record customer estimate decision (Approved or Rejected)",
    description="Office/Admin records whether customer approved or rejected the repair estimate, method, and notes.",
)
def record_estimate_decision(
    service_request_id: uuid.UUID,
    decision_in: EstimateDecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(office_or_admin),
) -> Any:
    """
    Record customer approval or rejection of the repair estimate.
    
    Rules:
    - Only office/admin can record customer estimate approval/rejection.
    - Service request must have an estimated_cost configured.
    - Rejects duplicate identical decisions under concurrent requests.
    - If approved: transitions status to 'approved' (if currently 'estimated' or 'received'/'diagnosing')
      and stores approval audit (timestamp, user, method, notes).
    - If rejected: marks estimate_approval_status='rejected'.
    """
    service_request = (
        db.query(ServiceRequest)
        .filter(ServiceRequest.id == service_request_id)
        .with_for_update(of=ServiceRequest)
        .first()
    )
    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service request '{service_request_id}' not found.",
        )

    if service_request.status in (ServiceRequestStatus.DELIVERED, ServiceRequestStatus.CANCELLED):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot record estimate decision for a service request in '{service_request.status.value}' status.",
        )

    if service_request.estimated_cost is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot record decision on a service request without an estimated cost. Prepare an estimate first.",
        )

    if service_request.estimate_approval_status == decision_in.decision:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Estimate is already '{decision_in.decision.value}'.",
        )

    now = datetime.now(timezone.utc)
    old_status = service_request.status

    if decision_in.decision == EstimateApprovalStatus.APPROVED:
        service_request.estimate_approval_status = EstimateApprovalStatus.APPROVED
        service_request.estimate_approved_at = now
        service_request.estimate_approved_by_user_id = current_user.id
        service_request.estimate_approval_method = decision_in.approval_method or "phone"
        service_request.estimate_approval_notes = decision_in.notes

        # Create immutable estimate approval history entry
        approval_history = EstimateApprovalHistory(
            service_request_id=service_request.id,
            estimate_amount=service_request.estimated_cost,
            decision=EstimateDecisionType.APPROVED,
            decided_by_user_id=current_user.id,
            decided_at=now,
            communication_method=service_request.estimate_approval_method,
            notes=decision_in.notes,
        )
        db.add(approval_history)

        if service_request.status in (ServiceRequestStatus.ESTIMATED, ServiceRequestStatus.RECEIVED, ServiceRequestStatus.DIAGNOSING):
            service_request.status = ServiceRequestStatus.APPROVED

            history = ServiceStatusHistory(
                service_request_id=service_request.id,
                from_status=old_status,
                to_status=ServiceRequestStatus.APPROVED,
                changed_by_user_id=current_user.id,
                internal_notes=f"Customer approved estimate via {service_request.estimate_approval_method}. Notes: {decision_in.notes or 'None'}",
                customer_visible_notes="Repair estimate approved by customer. Work is scheduled to proceed.",
                created_at=now,
            )
            db.add(history)
    else:
        service_request.estimate_approval_status = EstimateApprovalStatus.REJECTED
        service_request.estimate_approved_at = now
        service_request.estimate_approved_by_user_id = current_user.id
        service_request.estimate_approval_method = decision_in.approval_method or "phone"
        service_request.estimate_approval_notes = decision_in.notes

        # Create immutable estimate rejection history entry
        rejection_history = EstimateApprovalHistory(
            service_request_id=service_request.id,
            estimate_amount=service_request.estimated_cost,
            decision=EstimateDecisionType.REJECTED,
            decided_by_user_id=current_user.id,
            decided_at=now,
            communication_method=service_request.estimate_approval_method,
            notes=decision_in.notes,
        )
        db.add(rejection_history)

        history = ServiceStatusHistory(
            service_request_id=service_request.id,
            from_status=old_status,
            to_status=service_request.status,
            changed_by_user_id=current_user.id,
            internal_notes=f"Customer rejected estimate via {service_request.estimate_approval_method}. Reason: {decision_in.notes or 'None'}",
            customer_visible_notes="Repair estimate was declined.",
            created_at=now,
        )
        db.add(history)

    sync_payment_status(db, service_request)
    service_request.updated_at = now

    try:
        db.commit()
        db.refresh(service_request)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to record estimate decision. Please try again.",
        ) from exc

    return EstimateDecisionResponse(
        service_request_id=service_request.id,
        service_number=service_request.service_number,
        status=service_request.status,
        estimate_approval_status=service_request.estimate_approval_status,
        estimate_approved_at=service_request.estimate_approved_at,
        estimate_approved_by_user_id=service_request.estimate_approved_by_user_id,
        estimate_approval_method=service_request.estimate_approval_method,
        estimate_approval_notes=service_request.estimate_approval_notes,
    )


@router.get(
    "/requests/{service_request_id}/estimate-history",
    response_model=List[EstimateApprovalHistoryResponse],
    summary="Get estimate approval and decision history",
    description="Retrieve chronological history of approvals, rejections, and invalidations for this service request.",
)
def get_estimate_history(
    service_request_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(office_or_admin),
) -> Any:
    """
    List all estimate approval history records (approved, rejected, invalidated).
    """
    service_request = db.query(ServiceRequest).filter(ServiceRequest.id == service_request_id).first()
    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service request '{service_request_id}' not found.",
        )

    history = (
        db.query(EstimateApprovalHistory)
        .options(joinedload(EstimateApprovalHistory.decided_by_user))
        .filter(EstimateApprovalHistory.service_request_id == service_request_id)
        .order_by(EstimateApprovalHistory.decided_at.desc())
        .all()
    )

    return [
        EstimateApprovalHistoryResponse(
            id=h.id,
            service_request_id=h.service_request_id,
            estimate_amount=h.estimate_amount,
            decision=h.decision,
            decided_by_user_id=h.decided_by_user_id,
            decided_by_name=h.decided_by_user.full_name if h.decided_by_user else None,
            decided_at=h.decided_at,
            communication_method=h.communication_method,
            notes=h.notes,
        )
        for h in history
    ]


@router.post(
    "/requests/{service_request_id}/customer-update",
    response_model=ServiceRequestDetailResponse,
    summary="Publish customer-visible progress update",
    description="Office/Admin updates customer-visible notes shown on public tracking and creates a history entry.",
)
def publish_customer_update(
    service_request_id: uuid.UUID,
    update_in: OfficeCustomerUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(office_or_admin),
) -> Any:
    """
    Publish an official customer-visible update.
    """
    service_request = (
        db.query(ServiceRequest)
        .filter(ServiceRequest.id == service_request_id)
        .with_for_update(of=ServiceRequest)
        .options(
            joinedload(ServiceRequest.customer),
            joinedload(ServiceRequest.assigned_technician),
            joinedload(ServiceRequest.registered_by_user),
            joinedload(ServiceRequest.branch),
            selectinload(ServiceRequest.status_history).joinedload(ServiceStatusHistory.changed_by_user),
        )
        .first()
    )
    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service request '{service_request_id}' not found.",
        )

    now = datetime.now(timezone.utc)
    service_request.customer_progress_update = update_in.customer_progress_update
    service_request.updated_at = now

    history = ServiceStatusHistory(
        service_request_id=service_request.id,
        from_status=service_request.status,
        to_status=service_request.status,
        changed_by_user_id=current_user.id,
        internal_notes=update_in.internal_notes or f"Office update published by {current_user.full_name}",
        customer_visible_notes=update_in.customer_progress_update,
        created_at=now,
    )
    db.add(history)

    try:
        db.commit()
        db.refresh(service_request)
        return service_request
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to publish customer update. Please try again.",
        ) from exc


@router.post(
    "/requests/{service_request_id}/verify",
    response_model=ServiceRequestDetailResponse,
    summary="Office verification of completed repair",
    description="Office/Admin reviews technician-tested work and marks the machine ready for collection.",
)
def verify_service_request(
    service_request_id: uuid.UUID,
    verify_in: OfficeVerificationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(office_or_admin),
) -> Any:
    """
    Office verification gate for completed repairs.
    
    Rules:
    - Service request must be in 'testing' status.
    - Records verified_by_user_id and verified_at timestamp.
    - Transitions status to 'ready_for_delivery'.
    - Updates customer-visible notes and/or final billing charges if provided,
      recalculating payment_status against immutable ledger history.
    - Creates immutable ServiceStatusHistory record.
    """
    service_request = (
        db.query(ServiceRequest)
        .filter(ServiceRequest.id == service_request_id)
        .with_for_update(of=ServiceRequest)
        .options(
            joinedload(ServiceRequest.customer),
            joinedload(ServiceRequest.assigned_technician),
            joinedload(ServiceRequest.registered_by_user),
            joinedload(ServiceRequest.branch),
            selectinload(ServiceRequest.status_history).joinedload(ServiceStatusHistory.changed_by_user),
        )
        .first()
    )
    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service request '{service_request_id}' not found.",
        )

    if service_request.status != ServiceRequestStatus.TESTING:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot verify service request in '{service_request.status.value}' status. Machine must be in 'testing' status after repair work.",
        )

    now = datetime.now(timezone.utc)
    old_status = service_request.status
    service_request.status = ServiceRequestStatus.READY_FOR_DELIVERY
    service_request.verified_by_user_id = current_user.id
    service_request.verified_at = now
    service_request.updated_at = now

    if verify_in.final_charges is not None:
        service_request.final_charges = verify_in.final_charges
        sync_payment_status(db, service_request)

    if verify_in.customer_progress_update:
        service_request.customer_progress_update = verify_in.customer_progress_update
    else:
        service_request.customer_progress_update = "Repair work verified and tested. Machine is ready for collection."

    history = ServiceStatusHistory(
        service_request_id=service_request.id,
        from_status=old_status,
        to_status=ServiceRequestStatus.READY_FOR_DELIVERY,
        changed_by_user_id=current_user.id,
        internal_notes=verify_in.internal_notes or f"Office verified by {current_user.full_name}",
        customer_visible_notes=service_request.customer_progress_update,
        created_at=now,
    )
    db.add(history)

    try:
        db.commit()
        db.refresh(service_request)
        return service_request
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to verify service request. Please try again.",
        ) from exc


@router.post(
    "/requests/{service_request_id}/deliver",
    response_model=ServiceRequestDetailResponse,
    summary="Record customer machine handover / delivery",
    description="Office/Admin confirms customer has collected machine, transitioning status to 'delivered'.",
)
def deliver_service_request(
    service_request_id: uuid.UUID,
    delivery_in: DeliveryRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(office_or_admin),
) -> Any:
    """
    Office delivery / collection handover.
    
    Rules:
    - Service request must be in 'ready_for_delivery' status.
    - Transitions status to 'delivered'.
    - Records immutable ServiceStatusHistory entry.
    """
    service_request = (
        db.query(ServiceRequest)
        .filter(ServiceRequest.id == service_request_id)
        .with_for_update(of=ServiceRequest)
        .options(
            joinedload(ServiceRequest.customer),
            joinedload(ServiceRequest.assigned_technician),
            joinedload(ServiceRequest.registered_by_user),
            joinedload(ServiceRequest.branch),
            selectinload(ServiceRequest.status_history).joinedload(ServiceStatusHistory.changed_by_user),
        )
        .first()
    )
    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service request '{service_request_id}' not found.",
        )

    if service_request.status != ServiceRequestStatus.READY_FOR_DELIVERY:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot mark delivered from '{service_request.status.value}' status. Machine must be verified and in 'ready_for_delivery' status.",
        )

    now = datetime.now(timezone.utc)
    old_status = service_request.status
    service_request.status = ServiceRequestStatus.DELIVERED
    service_request.updated_at = now
    if delivery_in.customer_notes:
        service_request.customer_progress_update = delivery_in.customer_notes

    history = ServiceStatusHistory(
        service_request_id=service_request.id,
        from_status=old_status,
        to_status=ServiceRequestStatus.DELIVERED,
        changed_by_user_id=current_user.id,
        internal_notes=delivery_in.internal_notes or f"Handed over to customer by {current_user.full_name}",
        customer_visible_notes=delivery_in.customer_notes or "Machine has been successfully delivered to customer.",
        created_at=now,
    )
    db.add(history)

    try:
        db.commit()
        db.refresh(service_request)
        return service_request
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to mark service request as delivered. Please try again.",
        ) from exc


@router.patch(
    "/requests/{service_request_id}/payment",
    deprecated=True,
    summary="[Retired] Legacy direct payment status override",
    description="Retired to enforce PaymentTransaction ledger integrity. Use POST /payments, POST /waiver, or POST /verify.",
)
def update_payment(
    service_request_id: uuid.UUID,
    _: User = Depends(office_or_admin),
) -> Any:
    """
    Retired legacy payment override endpoint.
    Direct overwrites of payment_status without PaymentTransaction ledger records are prohibited.
    """
    raise HTTPException(
        status_code=status.HTTP_410_GONE,
        detail="This legacy payment endpoint is retired. Use POST /payments, POST /waiver, or POST /verify to maintain immutable ledger integrity.",
    )


@router.post(
    "/requests/{service_request_id}/payments",
    response_model=PaymentTransactionResponse,
    summary="Record a payment transaction",
    description="Office/Admin records a payment transaction against a service request and updates aggregate payment status.",
)
def record_payment_transaction(
    service_request_id: uuid.UUID,
    payment_in: PaymentTransactionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(office_or_admin),
) -> Any:
    """
    Record an individual payment transaction.
    
    Rules:
    - Rejects non-payment transaction types (refunds/waivers cannot be submitted here).
    - Amount must be > 0.
    - Target authorized billing is final_charges if present, else estimated_cost ONLY IF approved.
      An unapproved estimate cannot be treated as an authorized bill.
    - Enforces row-level lock and refund-aware balance cap (including ₹0.00 bills).
    - Updates aggregate payment_status via canonical ledger helper.
    """
    if payment_in.transaction_type is not None and payment_in.transaction_type != PaymentTransactionType.PAYMENT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Transaction type '{payment_in.transaction_type.value}' cannot be recorded through the payment collection endpoint.",
        )

    service_request = (
        db.query(ServiceRequest)
        .filter(ServiceRequest.id == service_request_id)
        .with_for_update(of=ServiceRequest)
        .first()
    )
    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service request '{service_request_id}' not found.",
        )

    existing_transactions = (
        db.query(PaymentTransaction)
        .filter(PaymentTransaction.service_request_id == service_request_id)
        .all()
    )
    summary = compute_ledger_summary(service_request, existing_transactions)
    authorized_amount = summary["authorized_amount"]

    if authorized_amount is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot record payment: No authorized bill found. Customer must approve an estimate, or final charges must be set.",
        )

    remaining = summary["balance_due"]
    if payment_in.amount > remaining:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Payment amount ₹{payment_in.amount} exceeds outstanding balance of ₹{remaining} (authorized bill: ₹{authorized_amount}).",
        )

    now = datetime.now(timezone.utc)
    transaction = PaymentTransaction(
        service_request_id=service_request.id,
        amount=payment_in.amount,
        transaction_type=PaymentTransactionType.PAYMENT,
        payment_method=payment_in.payment_method,
        reference_number=payment_in.reference_number,
        received_by_user_id=current_user.id,
        received_at=now,
        notes=payment_in.notes,
    )
    db.add(transaction)

    service_request.payment_status = derive_payment_status(
        authorized_amount=authorized_amount,
        total_paid=summary["total_paid"] + payment_in.amount,
        total_waived=summary["total_waived"],
        total_refunded=summary["total_refunded"],
    )
    service_request.updated_at = now

    try:
        db.commit()
        db.refresh(transaction)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to record payment transaction. Please try again.",
        ) from exc

    return PaymentTransactionResponse(
        id=transaction.id,
        service_request_id=transaction.service_request_id,
        amount=transaction.amount,
        transaction_type=transaction.transaction_type,
        payment_method=transaction.payment_method,
        reference_number=transaction.reference_number,
        received_by_user_id=transaction.received_by_user_id,
        received_by_name=current_user.full_name,
        received_at=transaction.received_at,
        notes=transaction.notes,
    )


@router.post(
    "/requests/{service_request_id}/waiver",
    response_model=PaymentTransactionResponse,
    summary="Record a payment waiver",
    description="Office/Admin records a management-approved payment discount or fee waiver.",
)
def record_payment_waiver(
    service_request_id: uuid.UUID,
    waiver_in: PaymentWaiverCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(office_or_admin),
) -> Any:
    """
    Record an explicit payment waiver.
    
    Rules:
    - Office/Admin only.
    - Amount must be > 0 with non-blank reason.
    - Enforces row-level lock and refund-aware balance cap (including ₹0.00 bills).
    - Preserves payment transactions and logs waiver as a distinct transaction type.
    """
    service_request = (
        db.query(ServiceRequest)
        .filter(ServiceRequest.id == service_request_id)
        .with_for_update(of=ServiceRequest)
        .first()
    )
    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service request '{service_request_id}' not found.",
        )

    existing_transactions = (
        db.query(PaymentTransaction)
        .filter(PaymentTransaction.service_request_id == service_request_id)
        .all()
    )
    summary = compute_ledger_summary(service_request, existing_transactions)
    authorized_amount = summary["authorized_amount"]

    if authorized_amount is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot record waiver: No authorized bill found. Customer must approve an estimate, or final charges must be set.",
        )

    remaining = summary["balance_due"]
    if waiver_in.amount > remaining:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Waiver amount ₹{waiver_in.amount} exceeds outstanding balance of ₹{remaining} (authorized bill: ₹{authorized_amount}).",
        )

    now = datetime.now(timezone.utc)
    transaction = PaymentTransaction(
        service_request_id=service_request.id,
        amount=waiver_in.amount,
        transaction_type=PaymentTransactionType.WAIVER,
        payment_method=None,
        reference_number=None,
        received_by_user_id=current_user.id,
        received_at=now,
        notes=f"Waiver Reason: {waiver_in.reason}",
    )
    db.add(transaction)

    service_request.payment_status = derive_payment_status(
        authorized_amount=authorized_amount,
        total_paid=summary["total_paid"],
        total_waived=summary["total_waived"] + waiver_in.amount,
        total_refunded=summary["total_refunded"],
    )
    service_request.updated_at = now

    try:
        db.commit()
        db.refresh(transaction)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to record payment waiver. Please try again.",
        ) from exc

    return PaymentTransactionResponse(
        id=transaction.id,
        service_request_id=transaction.service_request_id,
        amount=transaction.amount,
        transaction_type=transaction.transaction_type,
        payment_method=transaction.payment_method,
        reference_number=transaction.reference_number,
        received_by_user_id=transaction.received_by_user_id,
        received_by_name=current_user.full_name,
        received_at=transaction.received_at,
        notes=transaction.notes,
    )


@router.get(
    "/requests/{service_request_id}/payments",
    response_model=PaymentSummaryResponse,
    summary="Get payment transaction history and summary",
    description="Retrieve payment transaction log, total paid, total waived, and balance due for a service request.",
)
def get_payment_summary(
    service_request_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(office_or_admin),
) -> Any:
    """
    Retrieve payment transactions, total paid, total waived, total refunded, and balance due.
    """
    service_request = (
        db.query(ServiceRequest)
        .filter(ServiceRequest.id == service_request_id)
        .first()
    )
    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Service request '{service_request_id}' not found.",
        )

    transactions = (
        db.query(PaymentTransaction)
        .options(joinedload(PaymentTransaction.received_by_user))
        .filter(PaymentTransaction.service_request_id == service_request_id)
        .order_by(PaymentTransaction.received_at.desc())
        .all()
    )

    summary = compute_ledger_summary(service_request, transactions)

    tx_responses = [
        PaymentTransactionResponse(
            id=t.id,
            service_request_id=t.service_request_id,
            amount=t.amount,
            transaction_type=t.transaction_type,
            payment_method=t.payment_method,
            reference_number=t.reference_number,
            received_by_user_id=t.received_by_user_id,
            received_by_name=t.received_by_user.full_name if t.received_by_user else None,
            received_at=t.received_at,
            notes=t.notes,
        )
        for t in transactions
    ]

    return PaymentSummaryResponse(
        service_request_id=service_request.id,
        service_number=service_request.service_number,
        authorized_amount=summary["authorized_amount"],
        final_charges=service_request.final_charges,
        total_paid=summary["total_paid"],
        total_waived=summary["total_waived"],
        total_refunded=summary["total_refunded"],
        total_credited=summary["total_credited"],
        balance_due=summary["balance_due"],
        payment_status=service_request.payment_status,
        is_partially_waived=summary["is_partially_waived"],
        transactions=tx_responses,
    )
