from decimal import Decimal
from typing import Optional, Sequence, TypedDict
from sqlalchemy.orm import Session

from app.models import (
    EstimateApprovalStatus,
    PaymentStatus,
    PaymentTransaction,
    PaymentTransactionType,
    ServiceRequest,
)


class LedgerSummary(TypedDict):
    authorized_amount: Optional[Decimal]
    total_paid: Decimal
    total_waived: Decimal
    total_refunded: Decimal
    total_credited: Decimal
    balance_due: Decimal
    is_partially_waived: bool


def get_authorized_amount(service_request: ServiceRequest) -> Optional[Decimal]:
    """
    Determine the authoritative billable amount for a service request.

    Priority:
    1. Explicitly set final_charges (after office verification / billing).
    2. Approved estimated_cost (ONLY when estimate_approval_status is 'approved').
    """
    if service_request.final_charges is not None:
        return Decimal(service_request.final_charges)
    if (
        service_request.estimate_approval_status == EstimateApprovalStatus.APPROVED
        and service_request.estimated_cost is not None
    ):
        return Decimal(service_request.estimated_cost)
    return None


def compute_ledger_summary(
    service_request: ServiceRequest,
    transactions: Sequence[PaymentTransaction],
) -> LedgerSummary:
    """
    Compute canonical payment, waiver, refund, net credit, and balance due figures.

    Rules:
    - Waivers reduce customer balance due but NEVER increment total_paid (cash collected).
    - Refunds reduce total_credited and net cash collected.
    - balance_due is floored at Decimal("0.00") when authorized_amount exists.
    """
    total_paid = sum(
        (Decimal(t.amount) for t in transactions if t.transaction_type == PaymentTransactionType.PAYMENT),
        Decimal("0.00"),
    )
    total_waived = sum(
        (Decimal(t.amount) for t in transactions if t.transaction_type == PaymentTransactionType.WAIVER),
        Decimal("0.00"),
    )
    total_refunded = sum(
        (Decimal(t.amount) for t in transactions if t.transaction_type == PaymentTransactionType.REFUND),
        Decimal("0.00"),
    )

    total_credited = (total_paid + total_waived) - total_refunded
    net_paid = total_paid - total_refunded
    authorized = get_authorized_amount(service_request)
    balance_due = (
        max(Decimal("0.00"), authorized - total_credited)
        if authorized is not None
        else Decimal("0.00")
    )
    is_partially_waived = net_paid > Decimal("0.00") and total_waived > Decimal("0.00")

    return {
        "authorized_amount": authorized,
        "total_paid": total_paid,
        "total_waived": total_waived,
        "total_refunded": total_refunded,
        "total_credited": total_credited,
        "balance_due": balance_due,
        "is_partially_waived": is_partially_waived,
    }


def derive_payment_status(
    authorized_amount: Optional[Decimal],
    total_paid: Decimal,
    total_waived: Decimal,
    total_refunded: Decimal,
) -> PaymentStatus:
    """
    Derive canonical PaymentStatus ('pending' | 'partial' | 'paid' | 'waived')
    from ledger totals and the authoritative bill amount.
    """
    total_credited = (total_paid + total_waived) - total_refunded
    net_paid = total_paid - total_refunded

    if total_credited <= Decimal("0.00"):
        return PaymentStatus.PENDING

    if authorized_amount is not None and total_credited >= authorized_amount:
        if net_paid <= Decimal("0.00") and total_waived > Decimal("0.00"):
            return PaymentStatus.WAIVED
        return PaymentStatus.PAID

    return PaymentStatus.PARTIAL


def sync_payment_status(
    db: Session,
    service_request: ServiceRequest,
    extra_transactions: Sequence[PaymentTransaction] = (),
) -> LedgerSummary:
    """
    Recompute ledger totals from persisted PaymentTransaction rows (plus any
    newly staged transaction objects) and update service_request.payment_status.
    """
    existing = (
        db.query(PaymentTransaction)
        .filter(PaymentTransaction.service_request_id == service_request.id)
        .all()
    )
    seen_ids = {t.id for t in existing if t.id is not None}
    all_transactions = list(existing) + [
        t for t in extra_transactions if t.id is None or t.id not in seen_ids
    ]

    summary = compute_ledger_summary(service_request, all_transactions)
    service_request.payment_status = derive_payment_status(
        authorized_amount=summary["authorized_amount"],
        total_paid=summary["total_paid"],
        total_waived=summary["total_waived"],
        total_refunded=summary["total_refunded"],
    )
    return summary
