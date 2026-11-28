from typing import Any, List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_password_hash
from app.models import User, UserRole
from app.schemas import UserResponse, UserCreate
from app.api.deps import RoleChecker

router = APIRouter()

# Only admin can manage users
admin_required = RoleChecker([UserRole.ADMIN])


@router.get("/", response_model=List[UserResponse])
def list_users(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    _: User = Depends(admin_required)
) -> Any:
    """
    List all staff members. Admin-only.
    """
    return db.query(User).offset(skip).limit(limit).all()


@router.post("/", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    user_in: UserCreate,
    db: Session = Depends(get_db),
    _: User = Depends(admin_required)
) -> Any:
    """
    Create a new employee user account. Admin-only.
    """
    existing = db.query(User).filter(User.email == user_in.email.lower()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A user with this email address already exists."
        )

    db_user = User(
        full_name=user_in.full_name,
        email=user_in.email.lower(),
        phone=user_in.phone,
        password_hash=get_password_hash(user_in.password),
        role=user_in.role,
        is_active=user_in.is_active
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user
