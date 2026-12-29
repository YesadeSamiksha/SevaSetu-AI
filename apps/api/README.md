# Seva Setu AI — Backend API (`apps/api`)

FastAPI + async PyMongo backend for Seva Setu AI.

## Setup

1. Create and activate the virtual environment:
   ```powershell
   cd apps\api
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
   - Public registration creates `customer` accounts only.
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
cd apps\api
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
  - `POST /api/v1/auth/register` (creates `customer` accounts only; `employee` and `admin` are rejected)
  - `POST /api/v1/auth/login`
  - `GET /api/v1/auth/me`
  - `POST /api/v1/auth/logout` (stateless acknowledgement only; does **not** maintain a server-side token revocation blocklist — clients must discard the JWT)

---

## Customer APIs (`app/api/routes/customer.py`)

All routes require `Authorization: Bearer <token>` with role `customer`.

- **Profile:**
  - `GET /api/v1/customer/profile`
  - `PATCH /api/v1/customer/profile` (`{"full_name": "Aarav Mehta", "preferred_language": "hi"}`)
- **Tickets:**
  - `POST /api/v1/customer/tickets`
    ```json
    {
      "title": "Duplicate invoice charge",
      "description": "Charged twice on order ORD-9102.",
      "order_ref": "ORD-9102",
      "category": "billing",
      "detected_language": "hi"
    }
    ```
  - `GET /api/v1/customer/tickets?status=open&skip=0&limit=20`
  - `GET /api/v1/customer/tickets/{ticket_id}`
- **Messages:**
  - `GET /api/v1/customer/tickets/{ticket_id}/messages`
  - `POST /api/v1/customer/tickets/{ticket_id}/messages` (`{"original_text": "...", "language": "hi", "channel": "chat"}`)
- **Notifications:**
  - `GET /api/v1/customer/notifications?unread_only=false`
  - `PATCH /api/v1/customer/notifications/{notification_id}/read`
- **AI Chat & Voice (Sarvam AI):**
  - `POST /api/v1/customer/ai-chat` — Persists customer message, generates reply via `sarvam-105b` (`/v2/chat/completions`), translates via `mayura:v1` (`/translate`) when non-English, and persists AI message.
  - `POST /api/v1/customer/voice/transcribe` — Transcribes audio via `saaras:v4` (`/speech-to-text`).
  - `POST /api/v1/customer/voice/speak` — Synthesizes WAV audio via `bulbul:v4-flash` (`/text-to-speech`).

---

## Employee APIs (`app/api/routes/employee.py`)

All routes require `Authorization: Bearer <token>` with role `employee` and enforce ticket assignment (`assigned_employee_id == current_user.id`).

- **Profile & Summary:**
  - `GET /api/v1/employee/profile`
  - `GET /api/v1/employee/dashboard/summary`
  - `GET /api/v1/employee/activity?limit=20`
- **Assigned Ticket Queue & Status:**
  - `GET /api/v1/employee/tickets?status=in_progress&priority=urgent&skip=0&limit=20`
  - `GET /api/v1/employee/tickets/{ticket_id}`
  - `PATCH /api/v1/employee/tickets/{ticket_id}/status` (`{"status": "in_progress"}`) — Validates transitions and records an `audit_logs` entry.
- **Internal Notes (`internal_notes` collection):**
  - `POST /api/v1/employee/tickets/{ticket_id}/notes` (`{"note_text": "Verified payment log."}`)
  - `GET /api/v1/employee/tickets/{ticket_id}/notes` — Stored in a dedicated `internal_notes` collection, isolated from customer-visible `messages`.
- **AI Copilot:**
  - `GET /api/v1/employee/tickets/{ticket_id}/ai-context` — Returns ticket details and conversation history. Add `?include_suggestions=true` for a `sarvam-105b` summary, reply draft and next actions.
  - `POST /api/v1/employee/ai/transform` — Polishes, rephrases or expands a reply, or summarizes the chat into a note.

---

## Admin APIs (`app/api/routes/admin.py`)

All routes require `Authorization: Bearer <token>` with role `admin`.

- **Dashboard & Analytics:**
  - `GET /api/v1/admin/dashboard/overview` — Ticket status counts, urgent count, and verified AI resolution rate, average resolution time, and SLA compliance (`null` when no resolved tickets exist).
  - `GET /api/v1/admin/analytics/trends?granularity=daily` (`daily` or `weekly`, optional `start_date`/`end_date`)
  - `GET /api/v1/admin/analytics/categories` — Counts and percentages grouped by category (`uncategorized` fallback).
- **Workforce Management:**
  - `GET /api/v1/admin/employees?search=Priya&is_active=true&skip=0&limit=20`
  - `PATCH /api/v1/admin/employees/{employee_id}/status` (`{"is_active": false}`) — Blocks self-deactivation and non-employee targets; logs to `audit_logs`.
- **Ticket Management & Assignment:**
  - `GET /api/v1/admin/tickets?status=open&priority=urgent&ticket_code=4821&skip=0&limit=20`
  - `GET /api/v1/admin/tickets/{ticket_id}` — Returns `ticket`, `messages`, and `internal_notes`.
  - `PATCH /api/v1/admin/tickets/{ticket_id}/assign` (`{"assigned_employee_id": "<id>"}` or `null` to unassign and revert to `open`) — Validates active employee role; logs to `audit_logs`.
- **SLA Policies (`sla_policies` collection):**
  - `GET /api/v1/admin/sla/policies`
  - `POST /api/v1/admin/sla/policies` (`{"priority": "urgent", "first_response_minutes": 15, "resolution_minutes": 120, "is_active": true}`) — Prevents duplicate active policies per priority.
  - `PATCH /api/v1/admin/sla/policies/{policy_id}`
- **Audit Logs & AI Context:**
  - `GET /api/v1/admin/audit-logs?actor_id=&action_type=&ticket_code=&skip=0&limit=20` (read-only)
  - `GET /api/v1/admin/ai-context` — Structured summary (`"ai_integrated": false`).
