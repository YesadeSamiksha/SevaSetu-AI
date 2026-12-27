# Seva Setu AI — Backend API (`apps/api`)

FastAPI + async PyMongo backend for Seva Setu AI.

## Setup

1. Create and activate the virtual environment:
   ```powershell
   cd "d:\Samiksha Folder\internship\SevaSetu-AI\apps\api"
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```
2. Install dependencies:
   ```powershell
   pip install -r requirements.txt
   ```
3. Configure environment variables:
   ```powershell
   Copy-Item .env.example .env
   ```
   Fill in `MONGODB_URI` with your MongoDB Atlas connection string.

## Run Locally

```powershell
uvicorn app.main:app --reload --port 8000
```

- Swagger UI: `http://localhost:8000/docs`
- App Health: `http://localhost:8000/health`
- Database Health: `http://localhost:8000/health/db`

---

## MongoDB Collections & Schemas (`seva_setu_ai`)

1. **`users`** (`app/models/user.py`)
   - Stores platform accounts (`customer`, `employee`, `admin`).
   - Public registration restricts roles to `customer` and `employee`.
   - `UserPublic` excludes `password_hash` from API responses.
2. **`tickets`** (`app/models/ticket.py`)
   - Stores customer complaints, priority (`low`, `medium`, `high`, `urgent`), lifecycle status (`open`, `assigned`, `in_progress`, `pending`, `resolved`, `closed`), `sla_deadline`, and AI triage fields (`ai_summary`, `suggested_policy`, `suggested_reply`, `confidence_score`).
3. **`messages`** (`app/models/message.py`)
   - Stores conversation turns (`customer`, `ai`, `employee`) across `chat` and `voice` channels with `original_text` and optional `translated_text`.
4. **`notifications`** (`app/models/notification.py`)
   - Stores per-user alerts (`user_id`, `message`, `notification_type`, `is_read`, `created_at`).
5. **`audit_logs`** (`app/models/audit_log.py`)
   - Stores immutable operational & AI audit entries (`actor_id`, `actor_name`, `action_type`, `ticket_code`, `details`, `created_at`).

---

## Repository & Serialization Architecture

- **`app/db/serialization.py`:** Converts MongoDB `ObjectId` values to string `id` fields and provides timezone-aware `utc_now()` timestamps so no raw BSON objects leak into API responses.
- **`app/repositories/`:** Separate async repository classes (`UserRepository`, `TicketRepository`, `MessageRepository`, `NotificationRepository`, `AuditRepository`) that accept an `AsyncCollection` via dependency injection and return `None` when a record is not found.

---

## MongoDB Indexes (`app/db/indexes.py`)

Initialized idempotently on startup after MongoDB connects:

- `users`: unique `email` (`idx_users_email_unique`)
- `tickets`: unique `ticket_code` (`idx_tickets_code_unique`), `(customer_id, created_at DESC)`, `(assigned_employee_id, status)`, `(status, sla_deadline)`
- `messages`: `(ticket_id, created_at ASC)`
- `notifications`: `(user_id, is_read, created_at DESC)`
- `audit_logs`: `(actor_id, created_at DESC)`, `(ticket_code, created_at DESC)`

---

## Running Tests

```powershell
cd "d:\Samiksha Folder\internship\SevaSetu-AI\apps\api"
.\.venv\Scripts\python.exe -m pytest -v
```

---

## Authentication & Authorization (`app/api/routes/auth.py`)

- **Password Hashing:** Uses **Argon2id** (`argon2-cffi`). Plaintext passwords are never stored or returned.
- **JWT Access Tokens:** Signed with `JWT_SECRET_KEY` (`JWT_ALGORITHM=HS256`, `ACCESS_TOKEN_EXPIRE_MINUTES=60` in `.env`). Tokens carry `sub` (user ID), `role`, `iat`, and `exp`.
- **Role Guards (`app/api/dependencies/auth.py`):**
  - `get_current_user`: Validates Bearer JWT and fetches the active user from MongoDB.
  - `require_customer`, `require_employee`, `require_admin`: Enforce role-based access (`403 Forbidden` on mismatch).
- **Endpoints:**
  - `POST /api/v1/auth/register` (public `customer` / `employee` only; `admin` blocked)
  - `POST /api/v1/auth/login`
  - `GET /api/v1/auth/me`
  - `POST /api/v1/auth/logout` (stateless acknowledgement only; does **not** maintain a server-side token revocation blocklist — clients must discard the JWT)
