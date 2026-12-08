import re
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy.orm import Session
from app.models import ServiceIdSequence, ServiceRequest


def generate_service_number(
    db: Session,
    year: Optional[int] = None,
    month: Optional[int] = None,
) -> str:
    """
    Concurrency-safe generation of unique Service IDs in the format SRV-YYYY-MM-NNNN.
    
    Guarantees:
    - Concurrency-safe: Uses SELECT ... FOR UPDATE row-level locking on service_id_sequences.
    - Prevents collision with seeded or existing service requests: If sequence row is uninitialized,
      it inspects existing service_number values for that year to start after the highest existing sequence.
    - Zero gaps from rollback when called within the intake transaction right before commit.
    """
    now = datetime.now(timezone.utc)
    target_year = year or now.year
    target_month = month or now.month

    # 1. Acquire row-level lock on the sequence record for the given year
    seq_record = (
        db.query(ServiceIdSequence)
        .filter(ServiceIdSequence.year == target_year)
        .with_for_update()
        .first()
    )

    if not seq_record:
        # Initialize sequence for this year, checking any existing records in service_requests
        existing_numbers = (
            db.query(ServiceRequest.service_number)
            .filter(
                (ServiceRequest.service_number.like(f"SRV-{target_year}-%"))
                | (ServiceRequest.service_number.like(f"SR-{target_year}-%"))
            )
            .all()
        )
        max_existing_seq = 0
        pattern = re.compile(rf"^SRV?-{target_year}-(?:\d{{2}}-)?(\d+)$")
        for (num_str,) in existing_numbers:
            match = pattern.match(num_str)
            if match:
                val = int(match.group(1))
                if val > max_existing_seq:
                    max_existing_seq = val

        seq_record = ServiceIdSequence(year=target_year, last_seq=max_existing_seq + 1)
        db.add(seq_record)
        db.flush()
        next_val = seq_record.last_seq
    else:
        seq_record.last_seq += 1
        db.flush()
        next_val = seq_record.last_seq

    return f"SRV-{target_year}-{target_month:02d}-{next_val:04d}"
