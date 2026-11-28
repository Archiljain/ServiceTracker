# ServiceTrack — Industrial Machinery Service Management System

ServiceTrack is a robust service management platform tailored for industrial machinery distributors and service centers. It replaces manual paper slips with an auditable digital service tracking workflow.

This repository holds the **Sprint 1 Project Foundation**, implementing the backend API, database schemas, role-based security, Alembic migrations, and the frontend management dashboard.

---

## 1. Architecture Overview

- **Backend**: Python 3.13 + FastAPI
- **Database**: PostgreSQL (Supabase compatible) / SQLite for local development
- **ORM & Migrations**: SQLAlchemy 2.0 + Alembic
- **Authentication**: JWT Bearer Tokens + Bcrypt password hashing
- **Role-Based Access Control (RBAC)**: `admin`, `office`, and `technician`
- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS v4
- **Routing & State**: React Router DOM + Context API with persistent token handling

---

## 2. Directory Structure

```text
Service Tracker/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── deps.py               # Authentication & RBAC dependency injection
│   │   │   └── v1/
│   │   │       ├── api.py            # API V1 Router
│   │   │       └── endpoints/
│   │   │           ├── auth.py       # Login & /me endpoints
│   │   │           ├── health.py     # System & DB health verification
│   │   │           └── users.py      # Admin user management
│   │   ├── core/
│   │   │   ├── config.py             # Pydantic Settings & environment config
│   │   │   ├── create_admin.py       # Secure CLI script for initial admin creation
│   │   │   ├── database.py           # SQLAlchemy engine & cross-dialect GUID
│   │   │   └── security.py           # Bcrypt hashing & JWT generation
│   │   ├── models/
│   │   │   └── __init__.py           # User, Branch, Customer, ServiceRequest models
│   │   ├── schemas/
│   │   │   └── __init__.py           # Pydantic v2 schemas
│   │   └── main.py                   # FastAPI application & centralized exception handling
│   ├── migrations/                   # Alembic environment and versions
│   ├── tests/
│   │   ├── conftest.py               # In-memory test engine & mock fixtures
│   │   ├── test_auth.py              # Login & credential verification tests
│   │   ├── test_health.py            # Healthcheck & DB test
│   │   └── test_users.py             # RBAC & staff creation tests
│   ├── .env.example                  # Template configuration
│   ├── pytest.ini                    # Pytest configuration
│   └── requirements.txt              # Backend dependencies
├── frontend/
│   ├── src/
│   │   ├── components/               # ProtectedRoute and UI primitives
│   │   ├── hooks/                    # useAuth Context & state hook
│   │   ├── layouts/                  # MainLayout (Industrial header, navigation, status bar)
│   │   ├── pages/                    # LoginPage, DashboardPage, UsersPage
│   │   ├── services/                 # api.ts (HTTP client) & auth.ts
│   │   ├── types/                    # TypeScript interfaces
│   │   ├── App.tsx                   # Routes and application entry
│   │   ├── index.css                 # Tailwind CSS styles
│   │   └── main.tsx
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   └── vite.config.ts
├── .gitignore
└── README.md
```

---

## 3. Database Schema (Sprint 1)

1. **`users`**
   - `id`: UUID (Primary Key)
   - `full_name`: VARCHAR(255)
   - `email`: VARCHAR(255) (Unique, Indexed)
   - `phone`: VARCHAR(50) (Optional)
   - `password_hash`: VARCHAR(255) (Bcrypt hashed)
   - `role`: Enum (`admin`, `office`, `technician`)
   - `is_active`: BOOLEAN (Default True)
   - `created_at`, `updated_at`: TIMESTAMPTZ

2. **`branches`**
   - `id`: UUID (Primary Key)
   - `branch_name`: VARCHAR(255)
   - `address`: TEXT (Optional)
   - `is_active`: BOOLEAN (Default True)
   - `created_at`: TIMESTAMPTZ

3. **`customers`**
   - `id`: UUID (Primary Key)
   - `full_name`: VARCHAR(255)
   - `mobile_number`: VARCHAR(50) (Indexed)
   - `email`: VARCHAR(255) (Optional)
   - `created_at`, `updated_at`: TIMESTAMPTZ

4. **`service_requests`**
   - `id`: UUID (Primary Key)
   - `service_number`: VARCHAR(50) (Unique, Indexed)
   - `customer_id`: UUID (Foreign Key to `customers.id`)
   - `machine_brand`: VARCHAR(100)
   - `machine_model`: VARCHAR(100)
   - `machine_category`: VARCHAR(100)
   - `machine_serial_number`: VARCHAR(100) (Optional, Non-unique)
   - `reported_problem`: TEXT
   - `accessories_received`: TEXT (Optional)
   - `condition_notes`: TEXT (Optional)
   - `status`: Enum (`received`, `diagnosing`, `estimated`, `approved`, `repairing`, `waiting_parts`, `testing`, `ready_for_delivery`, `delivered`, `cancelled`)
   - `payment_status`: Enum (`pending`, `partial`, `paid`, `waived`)
   - `registered_by`: UUID (Foreign Key to `users.id`)
   - `branch_id`: UUID (Foreign Key to `branches.id`, Optional)
   - `created_at`, `updated_at`: TIMESTAMPTZ

---

## 4. Setup & Running Instructions

### Prerequisites
- Python 3.13 (or 3.11+)
- Node.js 18+ and npm

### Backend Setup

1. **Create and activate a virtual environment**:
   ```bash
   cd backend
   py -3.13 -m venv venv
   # Windows:
   .\venv\Scripts\activate
   # Linux/macOS:
   source venv/bin/activate
   ```

2. **Install dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

3. **Configure Environment Variables**:
   Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   For Supabase, update `DATABASE_URL` with your Supabase pooled connection string:
   ```env
   DATABASE_URL=postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres
   ```
   *(For quick local evaluation without Postgres, `sqlite:///./servicetrack_dev.db` works out of the box).*

4. **Run Database Migrations**:
   ```bash
   alembic upgrade head
   ```

5. **Provision Initial Admin User (CLI)**:
   ```bash
   python app/core/create_admin.py
   ```
   The script prompts for the email, full name, and interactively reads the password using hidden inputs (`getpass`) so that credentials are never stored in terminal histories, process lists, or shell logs.

6. **Start the FastAPI Server**:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```
   - Interactive Swagger API Documentation: [http://localhost:8000/api/docs](http://localhost:8000/api/docs)
   - Health Check Endpoint: [http://localhost:8000/api/health](http://localhost:8000/api/health)

---

### Frontend Setup

1. **Install dependencies**:
   ```bash
   cd frontend
   npm install
   ```

2. **Start the Development Server**:
   ```bash
   npm run dev
   ```
   The application will be running at [http://localhost:5173](http://localhost:5173).

3. **Build for Production**:
   ```bash
   npm run build
   ```

---

## 5. Running the Test Suite

Run the automated backend test suite from the `backend/` directory:

```bash
cd backend
.\venv\Scripts\pytest -v
```

Tests verify:
- Application startup and health-check endpoint (`GET /api/health`).
- Database connectivity check without exposing sensitive internals.
- Successful authentication and JWT token delivery.
- Rejection of invalid credentials.
- Rejection of deactivated/inactive staff accounts.
- Access restrictions on protected endpoints (`GET /api/auth/me`).
- Role-based access control (Admin can list and provision staff; Office cannot).
- Protection against password hash exposure in all responses.
