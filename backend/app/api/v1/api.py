from fastapi import APIRouter
from app.api.v1.endpoints import (
    auth,
    users,
    health,
    customers,
    service_requests,
    technician,
    public_tracking,
    office,
)

api_router = APIRouter()

api_router.include_router(health.router, tags=["Health"])
api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])
api_router.include_router(users.router, prefix="/users", tags=["Users"])
api_router.include_router(customers.router, prefix="/customers", tags=["Customers"])
api_router.include_router(service_requests.router, prefix="/service-requests", tags=["Service Requests"])
api_router.include_router(technician.router, prefix="/technician", tags=["Technician"])
api_router.include_router(public_tracking.router, prefix="/public", tags=["Public Tracking"])
api_router.include_router(office.router, prefix="/office", tags=["Office Operations"])
