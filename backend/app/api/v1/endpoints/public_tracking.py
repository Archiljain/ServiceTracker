from typing import Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request, Response, status
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.core.security import hash_tracking_token
from app.models import Customer, ServiceRequest, ServiceRequestStatus, ServiceStatusHistory
from app.schemas import PublicTimelineEntry, PublicTrackingResponse

router = APIRouter()

# Safe, human-understandable default messages when no custom customer note is provided
DEFAULT_STATUS_MESSAGES: dict[str, dict[ServiceRequestStatus, str]] = {
    "en": {
        ServiceRequestStatus.RECEIVED: "Machine received at our service centre.",
        ServiceRequestStatus.DIAGNOSING: "Our technician is inspecting your machine.",
        ServiceRequestStatus.ESTIMATED: "Repair estimate is being prepared.",
        ServiceRequestStatus.APPROVED: "Repair work has been approved.",
        ServiceRequestStatus.REPAIRING: "Repair work is in progress.",
        ServiceRequestStatus.WAITING_PARTS: "We are waiting for the required parts.",
        ServiceRequestStatus.TESTING: "Your machine is undergoing testing.",
        ServiceRequestStatus.READY_FOR_DELIVERY: "Your machine is ready for collection.",
        ServiceRequestStatus.DELIVERED: "Your machine has been delivered.",
        ServiceRequestStatus.CANCELLED: "This service request has been cancelled.",
    },
    "hi": {
        ServiceRequestStatus.RECEIVED: "मशीन हमारे सर्विस सेंटर पर प्राप्त हुई।",
        ServiceRequestStatus.DIAGNOSING: "तकनीशियन आपकी मशीन की जांच कर रहे हैं।",
        ServiceRequestStatus.ESTIMATED: "रिपेयर अनुमान तैयार किया जा रहा है।",
        ServiceRequestStatus.APPROVED: "रिपेयर कार्य स्वीकृत हो गया है।",
        ServiceRequestStatus.REPAIRING: "रिपेयर कार्य प्रगति पर है।",
        ServiceRequestStatus.WAITING_PARTS: "आवश्यक स्पेयर पार्ट्स की प्रतीक्षा की जा रही है।",
        ServiceRequestStatus.TESTING: "आपकी मशीन का परीक्षण किया जा रहा है।",
        ServiceRequestStatus.READY_FOR_DELIVERY: "आपकी मशीन डिलीवरी / पिकअप के लिए तैयार है।",
        ServiceRequestStatus.DELIVERED: "आपकी मशीन डिलीवर कर दी गई है।",
        ServiceRequestStatus.CANCELLED: "यह सर्विस अनुरोध रद्द कर दिया गया है।",
    },
}


def mask_mobile_number(phone: Optional[str]) -> Optional[str]:
    """
    Masks the middle digits of a customer's phone number to protect personal privacy.
    E.g.: '9876543210' -> '987***3210', '+91 98765 43210' -> '+91 98****3210'
    """
    if not phone:
        return None
    cleaned = phone.strip()
    if len(cleaned) <= 4:
        return "****"
    if len(cleaned) >= 10:
        masked_middle = "*" * max(len(cleaned) - 7, 3)
        return f"{cleaned[:3]}{masked_middle}{cleaned[-4:]}"
    masked_middle = "*" * max(len(cleaned) - 4, 2)
    return f"{cleaned[:2]}{masked_middle}{cleaned[-2:]}"


@router.get(
    "/track/{tracking_token}",
    response_model=PublicTrackingResponse,
    summary="Public machine repair tracking",
    description="Allows customers to track repair progress using their unique tracking token without authentication.",
)
@limiter.limit(settings.RATE_LIMIT_PUBLIC_TRACKING)
def track_service_request(
    request: Request,
    response: Response,
    tracking_token: str = Path(..., description="Unique public tracking token"),
    lang: str = Query("en", pattern="^(en|hi)$", description="Language preference ('en' or 'hi')"),
    db: Session = Depends(get_db),
) -> Any:
    """
    Public customer tracking endpoint.
    
    Security:
    - Requires zero authentication or account creation.
    - Hashes the input token using SHA-256 and matches against tracking_token_hash.
    - Constant error response (404 Not Found) for invalid, malformed, or missing tokens.
    - Never exposes token hash, internal notes, technician notes, financial figures, or user IDs.
    - Masks customer phone number.
    """
    token_str = tracking_token.strip()
    if not token_str or len(token_str) < 8 or len(token_str) > 128:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Service tracking record not found.",
        )

    # Compute SHA-256 hash
    token_hash = hash_tracking_token(token_str)

    # Eager load customer and chronological status history
    service_request = (
        db.query(ServiceRequest)
        .options(
            joinedload(ServiceRequest.customer),
            selectinload(ServiceRequest.status_history),
        )
        .filter(ServiceRequest.tracking_token_hash == token_hash)
        .first()
    )

    if not service_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Service tracking record not found.",
        )

    # Select language dictionary (fallback to English)
    messages_dict = DEFAULT_STATUS_MESSAGES.get(lang, DEFAULT_STATUS_MESSAGES["en"])

    # Construct customer-safe chronological timeline
    timeline: list[PublicTimelineEntry] = []
    for hist in service_request.status_history:
        # Use customer-visible notes if present, else localized safe default
        if hist.customer_visible_notes and hist.customer_visible_notes.strip():
            msg = hist.customer_visible_notes.strip()
        else:
            msg = messages_dict.get(hist.to_status, "Status updated.")

        timeline.append(
            PublicTimelineEntry(
                status=hist.to_status,
                message=msg,
                timestamp=hist.created_at,
            )
        )

    # If timeline is empty, fall back to current status entry
    if not timeline:
        timeline.append(
            PublicTimelineEntry(
                status=service_request.status,
                message=messages_dict.get(service_request.status, "Status updated."),
                timestamp=service_request.created_at,
            )
        )

    return PublicTrackingResponse(
        service_number=service_request.service_number,
        machine_brand=service_request.machine_brand,
        machine_model=service_request.machine_model,
        machine_category=service_request.machine_category,
        machine_serial_number=service_request.machine_serial_number,
        created_at=service_request.created_at,
        status=service_request.status,
        customer_progress_update=service_request.customer_progress_update,
        customer_name=service_request.customer.full_name,
        masked_mobile_number=mask_mobile_number(service_request.customer.mobile_number),
        timeline=timeline,
    )
