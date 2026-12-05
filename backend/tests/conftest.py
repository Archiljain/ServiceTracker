import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.main import app
from app.core.database import Base, get_db
from app.core.security import get_password_hash, create_access_token
from app.models import User, UserRole

# In-memory SQLite for high-fidelity isolation in tests
SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture(scope="function")
def db_session():
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture(scope="function")
def client(db_session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def admin_user(db_session):
    user = User(
        full_name="Admin User",
        email="admin@test.com",
        phone="1234567890",
        password_hash=get_password_hash("AdminPass123"),
        role=UserRole.ADMIN,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def office_user(db_session):
    user = User(
        full_name="Office Staff",
        email="office@test.com",
        password_hash=get_password_hash("OfficePass123"),
        role=UserRole.OFFICE,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def inactive_user(db_session):
    user = User(
        full_name="Inactive Staff",
        email="inactive@test.com",
        password_hash=get_password_hash("InactivePass123"),
        role=UserRole.OFFICE,
        is_active=False,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def admin_token(admin_user):
    return create_access_token(subject=str(admin_user.id))


@pytest.fixture
def office_token(office_user):
    return create_access_token(subject=str(office_user.id))


@pytest.fixture
def technician_user(db_session):
    user = User(
        full_name="Technician Worker",
        email="tech@test.com",
        phone="9876543210",
        password_hash=get_password_hash("TechPass123"),
        role=UserRole.TECHNICIAN,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def technician_token(technician_user):
    return create_access_token(subject=str(technician_user.id))


@pytest.fixture
def other_technician_user(db_session):
    user = User(
        full_name="Second Technician",
        email="tech2@test.com",
        phone="9876543211",
        password_hash=get_password_hash("Tech2Pass123"),
        role=UserRole.TECHNICIAN,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def other_technician_token(other_technician_user):
    return create_access_token(subject=str(other_technician_user.id))


