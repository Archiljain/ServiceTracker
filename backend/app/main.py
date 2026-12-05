import logging
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
from slowapi.errors import RateLimitExceeded
import redis.exceptions
import limits.errors
from app.core.config import settings
from app.core.rate_limit import limiter, rate_limit_exceeded_handler, redact_sensitive_path, SensitivePathFilter
from app.api.v1.api import api_router

# Configure clean logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("servicetrack")

# Redact tracking tokens in application and uvicorn access logs
path_filter = SensitivePathFilter()
logger.addFilter(path_filter)
logging.getLogger("uvicorn.access").addFilter(path_filter)

is_production = settings.ENVIRONMENT.strip().lower() == "production"

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=None if is_production else f"{settings.API_V1_STR}/openapi.json",
    docs_url=None if is_production else f"{settings.API_V1_STR}/docs",
    redoc_url=None if is_production else f"{settings.API_V1_STR}/redoc",
)

# Attach rate limiter to application state
app.state.limiter = limiter

# CORS middleware with validated origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Centralized Exception Handlers
@app.exception_handler(redis.exceptions.RedisError)
@app.exception_handler(limits.errors.StorageError)
async def redis_storage_error_handler(request: Request, exc: Exception):
    if "/public/track" in request.url.path:
        safe_path = redact_sensitive_path(request.url.path)
        logger.error(f"Public tracking rate limiter Redis failure on {request.method} {safe_path}: {type(exc).__name__}")
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"detail": "Public tracking service is temporarily unavailable. Please try again later."},
            headers={"Retry-After": "30"}
        )
    return await general_exception_handler(request, exc)


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
    return rate_limit_exceeded_handler(request, exc)


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    response = JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail},
    )
    if hasattr(request.app.state, "limiter"):
        view_limit = getattr(request.state, "view_rate_limit", None)
        if view_limit:
            response = request.app.state.limiter._inject_headers(response, view_limit)
    return response


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = []
    for err in exc.errors():
        loc = " -> ".join([str(x) for x in err.get("loc", []) if x != "body"])
        errors.append({"field": loc, "message": err.get("msg")})
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={"detail": "Validation error", "errors": errors},
    )


@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception):
    # Log internal error without exposing bearer tracking tokens in paths or sensitive traces
    safe_path = redact_sensitive_path(request.url.path)
    logger.error(f"Unhandled server error at {request.method} {safe_path}: {str(exc)}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An internal server error occurred."},
    )


# Include API Router for both versioned /api/v1 and prefix /api
app.include_router(api_router, prefix="/api/v1")
if settings.API_V1_STR != "/api/v1":
    app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/")
def root():
    return {
        "message": f"Welcome to {settings.PROJECT_NAME}",
        "docs": f"{settings.API_V1_STR}/docs",
        "health": f"{settings.API_V1_STR}/health"
    }
