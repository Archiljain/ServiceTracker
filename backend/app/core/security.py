from datetime import datetime, timedelta, timezone
from typing import Optional, Any, Union
import secrets
import hashlib
from jose import jwt
from passlib.context import CryptContext
from app.core.config import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def create_access_token(subject: Union[str, Any], expires_delta: Optional[timedelta] = None) -> str:
    if not settings.SECRET_KEY or not settings.SECRET_KEY.strip():
        raise ValueError("SECRET_KEY is not configured.")
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    
    to_encode = {"exp": expire, "sub": str(subject)}
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return encoded_jwt


def hash_tracking_token(token: str) -> str:
    """Returns SHA-256 hex digest of a tracking token for secure storage/lookup."""
    return hashlib.sha256(token.strip().encode("utf-8")).hexdigest()


def generate_tracking_token() -> tuple[str, str]:
    """
    Generates a secure high-entropy public tracking token and its SHA-256 hash.
    Returns (raw_token, token_hash).
    Only raw_token is shared with customer. Only token_hash is stored in the database.
    """
    raw_token = f"trk_{secrets.token_urlsafe(18)}"
    token_hash = hash_tracking_token(raw_token)
    return raw_token, token_hash
