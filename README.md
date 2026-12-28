# Seva Setu AI

**Multilingual AI-Powered Customer Support & Workforce Intelligence Platform**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://sevasetu-connect.vercel.app/)
[![Demo Video](https://img.shields.io/badge/Demo%20Video-Google%20Drive-4285F4?style=for-the-badge&logo=googledrive&logoColor=white)](https://drive.google.com/file/d/1nx3Yp2X9GiQbX1e3QHCuctMOdLGlX76V/view?usp=drivesdk)
[![Frontend](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.10-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![MongoDB Atlas](https://img.shields.io/badge/MongoDB%20Atlas-PyMongo%20Async-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)
[![Backend Hosting](https://img.shields.io/badge/Backend-Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)](https://render.com/)
[![AI](https://img.shields.io/badge/AI-Sarvam%20AI-6366F1?style=for-the-badge)](https://www.sarvam.ai/)

---

## 🔗 Quick Links

- **Live Application:** [https://sevasetu-connect.vercel.app/](https://sevasetu-connect.vercel.app/)
- **Demo Video (Hinglish · 1080p):** [Watch on Google Drive](https://drive.google.com/file/d/1nx3Yp2X9GiQbX1e3QHCuctMOdLGlX76V/view?usp=drivesdk) — *voiced with Sarvam AI (`bulbul:v4-flash` / `shubh_enhi_ads`)*
- **Demo Videos Folder:** [Google Drive Folder](https://drive.google.com/drive/folders/12H3OsZdJDpeKSRLZgSD85zNA9rAwbfN2)
- **GitHub Repository:** [https://github.com/YesadeSamiksha/SevaSetu-AI](https://github.com/YesadeSamiksha/SevaSetu-AI)

---

## 📑 Table of Contents

- [Project Overview & Problem Statement](#-project-overview--problem-statement)
- [Implementation Status](#-implementation-status)
- [Key Features](#-key-features)
- [Application Screenshots](#-application-screenshots)
- [Technology Stack](#-technology-stack)
- [System Architecture](#-system-architecture)
- [Project Folder Structure](#-project-folder-structure)
- [Local Installation & Setup (Windows PowerShell)](#-local-installation--setup-windows-powershell)
- [Environment Variables](#-environment-variables)
- [Running Locally](#-running-locally)
- [API Documentation](#-api-documentation)
- [Database Architecture](#-database-architecture)
- [AI Integration Workflow](#-ai-integration-workflow)
- [Authentication & Security](#-authentication--security)
- [Production Deployment](#-production-deployment)
- [Testing](#-testing)
- [Troubleshooting](#-troubleshooting)
- [Future Improvements](#-future-improvements)
- [Contributing](#-contributing)
- [License](#-license)
- [Author & Credits](#-author--credits)

---

## 🎯 Project Overview & Problem Statement

Customer support teams in India frequently handle high volumes of inquiries across multiple regional languages, fragmented ticket queues, and strict Service Level Agreements (SLAs). Existing support portals often lack native multilingual AI triage, forcing customers to communicate in English or wait for manual translation.

**Seva Setu AI** bridges this gap by combining:
- A **role-based web portal** for Customers, Support Employees, and Administrators.
- A **FastAPI + MongoDB Atlas backend** with persistent ticket, conversation, SLA, and audit workflows.
- **Sarvam AI** models (`sarvam-105b`, `mayura:v1`, `saaras:v4`, `bulbul:v4-flash`) for Indian-language customer chat, translation, speech-to-text, and text-to-speech.

---

## 📊 Implementation Status

To maintain complete transparency for reviewers and contributors, features are categorized by their current state in the repository:

| Capability | Status | Details |
| :--- | :--- | :--- |
| **Role-Based Authentication (`/login`, `/register`, JWT)** | ✅ Implemented End-to-End | Next.js UI connected to FastAPI `/api/v1/auth/*` with Argon2id hashing and JWT tokens. |
| **Customer AI Chat (`CustomerChatModal`)** | ✅ Implemented End-to-End | Connected to `POST /api/v1/customer/ai-chat` and `GET /api/v1/customer/tickets/{id}/messages` with MongoDB persistence and Sarvam AI (`sarvam-105b` + `mayura:v1`). |
| **Customer Tickets, Notifications & Voice APIs** | 🟡 Backend Implemented / UI Pending | FastAPI endpoints for tickets, notifications, STT (`saaras:v4`), and TTS (`bulbul:v4-flash`) are implemented and tested; Customer Dashboard cards currently use mock data. |
| **Employee Workspace & AI Copilot** | 🟡 Backend Implemented / UI Pending | FastAPI `/api/v1/employee/*` endpoints (assigned tickets, notes, status updates, AI copilot context) are implemented and tested; Employee Dashboard UI currently renders mock data. |
| **Admin Command Center & Analytics** | 🟡 Backend Implemented / UI Pending | FastAPI `/api/v1/admin/*` endpoints (KPI overview, trends, category analytics, SLA policies, audit logs) are implemented and tested; Admin Dashboard UI currently renders mock data. |
| **Forgot Password (`/forgot-password`)** | 🟡 UI Prototype | Frontend page exists without a backend email/reset-token service. |

---

## ✨ Key Features

- **Multilingual Customer AI Assistant:** Supports English (`en`), Hindi (`hi`), and Marathi (`mr`) in the live chat modal (with backend BCP-47 support extending to Tamil `ta` and Bengali `bn`), powered by Sarvam `sarvam-105b` and `mayura:v1`.
- **Persistent Ticket & Message History:** Automatically creates or resumes support tickets in MongoDB Atlas and preserves UTC-normalized message timestamps displayed in the user's local timezone (IST in India).
- **Role-Based Access Control (RBAC):** Distinct `customer`, `employee`, and `admin` roles enforced via FastAPI dependencies and frontend `AuthGuard`.
- **Employee Copilot & Internal Notes (Backend):** Structured ticket context, conversation history, internal employee-only notes, and optional AI-suggested summaries/replies.
- **Admin Analytics & SLA Management (Backend):** MongoDB aggregation pipelines for daily/weekly complaint trends, category breakdowns, SLA policy CRUD, employee status toggles, and audit logs.
- **Voice Processing Ready (Backend):** Sarvam `saaras:v4` Speech-to-Text (`POST /api/v1/customer/voice/transcribe`) and `bulbul:v4-flash` Text-to-Speech (`POST /api/v1/customer/voice/speak`) with strict MIME and 10 MB file validation.

---

## 📸 Application Screenshots

> **Note:** Live runtime screenshots are not yet captured in `apps/web/public/`. Design reference screens are available in `stitch-reference/*/screen.png`.

| View | Preview |
| :--- | :--- |
| **Landing Page** | ![Landing Page Placeholder](stitch-reference/landing_page/screen.png) |
| **Customer Portal & AI Chat** | ![Customer Portal Placeholder](stitch-reference/customer_portal/screen.png) |
| **Employee Workspace** | ![Employee Workspace Placeholder](stitch-reference/employee_workspace/screen.png) |
| **Admin Command Center** | ![Admin Command Center Placeholder](stitch-reference/admin_command_center/screen.png) |

---

## 🛠 Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16 (`16.5.3`), React 19 (`19.3.1`), TypeScript 5, Tailwind CSS 4, Lucide React |
| **Backend** | Python 3.10 (`3.10.8`), FastAPI (`>=0.115.0`), Uvicorn, Pydantic v2, `pydantic-settings` |
| **Database** | MongoDB Atlas via PyMongo `AsyncMongoClient` (`>=4.10.0`, `tz_aware=True`) |
| **AI Provider** | Sarvam AI REST APIs via `httpx2` (`sarvam-105b`, `mayura:v1`, `saaras:v4`, `bulbul:v4-flash`) |
| **Auth & Security** | PyJWT (`HS256`), `argon2-cffi` (Argon2id password hashing), explicit CORS middleware |
| **Testing** | `pytest`, `pytest-asyncio`, FastAPI `TestClient`, ESLint, `tsc --noEmit` |
| **Deployment** | Vercel (Frontend), Render (Backend), MongoDB Atlas (Database) |

---

## 🏗 System Architecture

```mermaid
flowchart LR
    User["User Browser (Customer / Employee / Admin)"]
    Vercel["Frontend on Vercel (Next.js 16 + React 19)"]
    Render["Backend API on Render (FastAPI + Uvicorn, Python 3.10)"]
    Mongo[("MongoDB Atlas (7 Collections via AsyncMongoClient)")]
    Sarvam["Sarvam AI REST API (sarvam-105b, mayura:v1, saaras:v4, bulbul:v4-flash)"]

    User -->|"HTTPS"| Vercel
    Vercel -->|"REST JSON + Bearer JWT (CORS Protected)"| Render
    Render -->|"Async BSON / UTC Dates"| Mongo
    Render -->|"HTTPS + api-subscription-key"| Sarvam
```

---

## 📁 Project Folder Structure

```text
SevaSetu-AI/
├── apps/
│   ├── api/                          # FastAPI backend (Render Root Directory)
│   │   ├── app/
│   │   │   ├── api/
│   │   │   │   ├── dependencies/     # Auth & repository DI providers
│   │   │   │   └── routes/           # health, auth, customer, employee, admin
│   │   │   ├── core/                 # Settings & JWT/Argon2 security
│   │   │   ├── db/                   # MongoDBManager, indexes, UTC serialization
│   │   │   ├── models/               # Pydantic v2 document models (7 collections)
│   │   │   ├── repositories/         # Async repository layer
│   │   │   ├── schemas/              # Request & response schemas
│   │   │   ├── services/ai/          # SarvamClient, Chat, Translation, Speech
│   │   │   └── main.py               # FastAPI app, lifespan, CORS, routers
│   │   ├── tests/                    # 8 pytest test suites (36 tests)
│   │   ├── .env.example              # Backend environment template
│   │   ├── .python-version           # Python 3.10.8
│   │   └── requirements.txt          # Python dependencies
│   └── web/                          # Next.js 16 frontend (Vercel Root Directory)
│       ├── public/                   # Static SVG assets
│       ├── src/
│       │   ├── app/                  # App Router pages (/, /login, /register, dashboards)
│       │   ├── components/           # UI, auth, layout, customer, employee, admin
│       │   ├── lib/                  # API client, auth storage, mock data
│       │   └── types/                # TypeScript interfaces
│       ├── .env.local.example        # Frontend environment template
│       └── package.json
└── stitch-reference/                 # UI design system & reference screens
```

---

## 💻 Local Installation & Setup (Windows PowerShell)

### Prerequisites
- **Python 3.10** (tested with `3.10.8`)
- **Node.js 20+** and **npm**
- **MongoDB Atlas** cluster URI (or local MongoDB instance)
- **Sarvam AI** API key

### 1. Clone the Repository
```powershell
git clone https://github.com/YesadeSamiksha/SevaSetu-AI.git
cd SevaSetu-AI
```

### 2. Backend Setup (`apps/api`)
```powershell
cd apps\api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```
Edit `apps\api\.env` and populate `MONGODB_URI`, `JWT_SECRET_KEY`, and `SARVAM_API_KEY`.

### 3. Frontend Setup (`apps/web`)
Open a new PowerShell terminal from the repository root:
```powershell
cd apps\web
npm install
Copy-Item .env.local.example .env.local
```

---

## 🔐 Environment Variables

### Backend (`apps/api/.env.example`)

| Variable | Required in Production | Default | Description |
| :--- | :--- | :--- | :--- |
| `APP_ENV` | Yes | `development` | Environment mode (`development` or `production`). |
| `APP_NAME` | No | `Seva Setu AI` | Application display name. |
| `MONGODB_URI` | Yes | `""` | MongoDB Atlas connection string. |
| `MONGODB_DB_NAME` | Yes | `seva_setu_ai` | Target MongoDB database name. |
| `CORS_ORIGINS` | Yes | `http://localhost:3000` | Comma-separated allowed frontend origins (no `*`). |
| `JWT_SECRET_KEY` | Yes | `""` | Signing secret (`>= 32` random chars in production). |
| `JWT_ALGORITHM` | No | `HS256` | JWT signing algorithm. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | `60` | JWT token lifetime in minutes. |
| `SARVAM_API_KEY` | Yes | `""` | Sarvam AI subscription key. |
| `SARVAM_BASE_URL` | No | `https://api.sarvam.ai` | Sarvam AI API base URL. |
| `SARVAM_CHAT_MODEL` | No | `sarvam-105b` | Chat completion model. |
| `SARVAM_STT_MODEL` | No | `saaras:v4` | Speech-to-Text model. |
| `SARVAM_TTS_MODEL` | No | `bulbul:v4-flash` | Text-to-Speech model. |
| `SARVAM_TRANSLATION_MODEL` | No | `mayura:v1` | Translation model. |
| `SARVAM_TIMEOUT_SECONDS` | No | `20.0` | HTTP request timeout for Sarvam AI calls. |

### Frontend (`apps/web/.env.local.example`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_API_BASE_URL` | Yes | `http://localhost:8000` | Base URL of the FastAPI backend (no trailing slash). |

---

## ▶ Running Locally

### Start the Backend (`apps/api`)
```powershell
cd apps\api
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
- Swagger UI: `http://localhost:8000/docs`
- Liveness Check: `http://localhost:8000/health`
- Database Check: `http://localhost:8000/health/db`

### Start the Frontend (`apps/web`)
```powershell
cd apps\web
npm run dev
```
- Web App: `http://localhost:3000`

---

## 📡 API Documentation

### Health & Root
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Service metadata and `/docs` link. |
| `GET` | `/health` | Public | Application liveness check (`200 OK`). |
| `GET` | `/health/db` | Public | MongoDB Atlas ping (`200 OK` or `503`). |

### Authentication (`/api/v1/auth`)
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Public | Register a `customer` or `employee` account. |
| `POST` | `/api/v1/auth/login` | Public | Authenticate credentials and issue JWT. |
| `GET` | `/api/v1/auth/me` | Bearer JWT | Return authenticated user profile. |
| `POST` | `/api/v1/auth/logout` | Bearer JWT | Client-side logout acknowledgement. |

### Customer (`/api/v1/customer`)
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` / `PATCH` | `/api/v1/customer/profile` | `customer` | View or update customer profile/language. |
| `POST` / `GET` | `/api/v1/customer/tickets` | `customer` | Create or list customer-owned tickets. |
| `GET` | `/api/v1/customer/tickets/{ticket_id}` | `customer` | Retrieve a single owned ticket. |
| `GET` / `POST` | `/api/v1/customer/tickets/{ticket_id}/messages` | `customer` | List or create ticket messages. |
| `GET` | `/api/v1/customer/notifications` | `customer` | List customer notifications (`unread_only` filter). |
| `PATCH` | `/api/v1/customer/notifications/{notification_id}/read` | `customer` | Mark a notification as read. |
| `POST` | `/api/v1/customer/ai-chat` | `customer` | Persist message, generate Sarvam AI reply, translate if needed. |
| `POST` | `/api/v1/customer/voice/transcribe` | `customer` | Transcribe audio via Sarvam `saaras:v4`. |
| `POST` | `/api/v1/customer/voice/speak` | `customer` | Synthesize speech audio via Sarvam `bulbul:v4-flash`. |

### Employee (`/api/v1/employee`)
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/employee/profile` | `employee` | Return authenticated employee profile. |
| `GET` | `/api/v1/employee/tickets` | `employee` | List tickets assigned to the employee. |
| `GET` | `/api/v1/employee/tickets/{ticket_id}` | `employee` | Retrieve assigned ticket details. |
| `PATCH` | `/api/v1/employee/tickets/{ticket_id}/status` | `employee` | Update ticket status with audit logging. |
| `POST` / `GET` | `/api/v1/employee/tickets/{ticket_id}/notes` | `employee` | Add or list internal employee-only notes. |
| `GET` | `/api/v1/employee/dashboard/summary` | `employee` | Compute assigned ticket metrics and avg resolution time. |
| `GET` | `/api/v1/employee/activity` | `employee` | List recent employee audit log entries. |
| `GET` | `/api/v1/employee/tickets/{ticket_id}/ai-context` | `employee` | Return ticket context and optional AI copilot suggestions. |

### Admin (`/api/v1/admin`)
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/dashboard/overview` | `admin` | Operational KPIs, AI resolution rate, SLA compliance. |
| `GET` | `/api/v1/admin/analytics/trends` | `admin` | Daily or weekly complaint trend aggregations. |
| `GET` | `/api/v1/admin/analytics/categories` | `admin` | Complaint distribution grouped by category. |
| `GET` | `/api/v1/admin/employees` | `admin` | List employees and active workload counts. |
| `PATCH` | `/api/v1/admin/employees/{employee_id}/status` | `admin` | Activate or deactivate an employee account. |
| `GET` | `/api/v1/admin/tickets` | `admin` | List all platform tickets with filters. |
| `GET` | `/api/v1/admin/tickets/{ticket_id}` | `admin` | Full ticket view with messages and internal notes. |
| `PATCH` | `/api/v1/admin/tickets/{ticket_id}/assign` | `admin` | Assign ticket to an employee with audit & notification. |
| `GET` / `POST` / `PATCH` | `/api/v1/admin/sla/policies` | `admin` | Manage SLA response/resolution policies. |
| `GET` | `/api/v1/admin/audit-logs` | `admin` | Query platform audit trail. |
| `GET` | `/api/v1/admin/ai-context` | `admin` | Aggregated operational context for AI reporting. |

---

## 🗄 Database Architecture

MongoDB Atlas stores 7 collections with idempotent indexes initialized on startup in [indexes.py](apps/api/app/db/indexes.py):

| Collection | Model | Key Fields & Purpose |
| :--- | :--- | :--- |
| `users` | `UserInDB` | Accounts (`customer`, `employee`, `admin`), Argon2id `password_hash`, `preferred_language`, `is_active`. Unique index on `email`. |
| `tickets` | `TicketDocument` | Support tickets (`#SS-*` `ticket_code`), `customer_id`, `assigned_employee_id`, `priority`, `status`, `sla_deadline`, AI triage metadata. |
| `messages` | `MessageDocument` | Conversation turns (`customer`, `ai`, `employee`), `channel` (`chat` / `voice`), `original_text`, `translated_text`, UTC `created_at`. |
| `internal_notes` | `InternalNoteDocument` | Private employee-only notes linked to `ticket_id` and `author_id`. |
| `notifications` | `NotificationDocument` | Per-user alerts (`ticket_assigned`, `ticket_updated`, `sla_warning`, `system`) with `is_read` status. |
| `sla_policies` | `SlaPolicyDocument` | Configurable `category`, `priority`, `response_time_minutes`, `resolution_time_minutes`, `is_active`. |
| `audit_logs` | `AuditLogDocument` | Immutable audit trail recording `actor_id`, `action_type`, `ticket_code`, and `details`. |

All `ObjectId` values are serialized to strings, and all `datetime` values are stored and serialized in UTC (`tz_aware=True`).

---

## 🤖 AI Integration Workflow

```mermaid
sequenceDiagram
    participant C as Customer UI
    participant API as FastAPI Customer AI Chat
    participant DB as MongoDB Atlas
    participant Chat as SarvamChat (sarvam-105b)
    participant Trans as SarvamTranslate (mayura:v1)

    C->>API: POST message + preferred_language + optional ticket_id
    API->>DB: Create ticket (if new) & persist customer message (UTC)
    API->>Chat: Generate reply using ticket context + last 10 messages
    Chat-->>API: English reply text
    alt preferred_language is not en/en-in
        API->>Trans: Translate reply to target BCP-47 language
        Trans-->>API: Translated reply text
    end
    API->>DB: Persist AI message (original_text + translated_text)
    API-->>C: Return ticket_id, persisted_message, ai_message, reply_text
```

- **Retry Idempotency:** If a transient AI error occurs after saving the customer message, retrying with the same message avoids duplicate customer message insertion.
- **Voice Endpoints:** `/api/v1/customer/voice/transcribe` (`saaras:v4`) and `/api/v1/customer/voice/speak` (`bulbul:v4-flash`) are implemented on the backend with temporary file cleanup and audio MIME validation.

---

## 🔒 Authentication & Security

- **Password Hashing:** Argon2id via `argon2-cffi` (`UserPublic` never exposes `password_hash`).
- **Stateless JWT:** Signed with `HS256` (`sub`, `role`, `iat`, `exp` claims); public registration is restricted to `customer` and `employee` roles.
- **Startup Guardrails:** `validate_jwt_settings()` and `validate_runtime_settings()` refuse startup if `JWT_SECRET_KEY` is missing or weak in production, if `CORS_ORIGINS` contains `*`, or if `MONGODB_URI`, `MONGODB_DB_NAME`, `SARVAM_API_KEY`, or `CORS_ORIGINS` are missing when `APP_ENV=production`.
- **Safe Logging & Error Handling:** MongoDB URIs, JWT secrets, and Sarvam API keys are never logged or returned in API responses.

---

## 🚀 Production Deployment

### 1. MongoDB Atlas
1. Create a cluster and configure a database user with read/write access.
2. Add Render's outbound IP addresses (or `0.0.0.0/0` for demo environments) under **Network Access**.
3. Copy the `mongodb+srv://...` connection string for `MONGODB_URI`.

### 2. Backend on Render
- **Root Directory:** `apps/api`
- **Runtime:** Python `3.10.8` (configured via `apps/api/.python-version`)
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Health Check Path:** `/health`
- **Environment Variables:** Set `APP_ENV=production`, `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET_KEY`, `SARVAM_API_KEY`, and `CORS_ORIGINS=https://sevasetu-connect.vercel.app`.

### 3. Frontend on Vercel
- **Root Directory:** `apps/web`
- **Framework Preset:** Next.js
- **Build Command:** `npm run build`
- **Environment Variable:** `NEXT_PUBLIC_API_BASE_URL=https://<your-render-service>.onrender.com`

---

## 🧪 Testing

### Backend (`apps/api`)
```powershell
cd apps\api
.\.venv\Scripts\python.exe -m compileall -q app tests
.\.venv\Scripts\python.exe -m pytest -v
```
Current coverage: **36 tests** across 8 test modules (`test_admin_apis.py`, `test_auth_and_authorization.py`, `test_customer_apis.py`, `test_employee_apis.py`, `test_milestone_7a_ai_chat.py`, `test_models_and_serialization.py`, `test_repositories_and_indexes.py`, `test_sarvam_ai.py`).

### Frontend (`apps/web`)
```powershell
cd apps\web
npx tsc --noEmit
npm run lint
npm run build
```

---

## 🛠 Troubleshooting

| Issue | Likely Cause | Fix |
| :--- | :--- | :--- |
| **Startup fails with `RuntimeError` in production** | Missing `JWT_SECRET_KEY` (`< 32` chars), `MONGODB_URI`, `SARVAM_API_KEY`, or wildcard `CORS_ORIGINS=*`. | Set all required variables in Render with an explicit `CORS_ORIGINS` URL. |
| **CORS errors in browser** | `CORS_ORIGINS` does not match the exact Vercel origin or includes a trailing slash. | Set `CORS_ORIGINS=https://sevasetu-connect.vercel.app` (no trailing `/`). |
| **`/health/db` returns `503`** | MongoDB Atlas IP allowlist blocks Render or `MONGODB_URI` is invalid. | Verify Atlas Network Access and `MONGODB_URI`. |
| **AI chat returns `502`/`503` or auth error** | Invalid or unconfigured `SARVAM_API_KEY`. | Verify `SARVAM_API_KEY` in Render environment variables. |

---

## 🗺 Future Improvements

- Connect Customer Dashboard complaint/notification cards, Employee Workspace, and Admin Command Center UIs to the existing FastAPI endpoints (replacing `mock-*-data.ts`).
- Wire microphone recording and audio playback controls in the frontend to `/api/v1/customer/voice/transcribe` and `/api/v1/customer/voice/speak`.
- Implement backend email delivery and token verification for `/forgot-password`.
- Add automated frontend unit/E2E tests (e.g., Playwright or Vitest).

---

## 🤝 Contributing

1. Fork the repository and create a feature branch from `main` (e.g., `feat/connect-employee-ui`).
2. Follow the existing code structure in `apps/api` and `apps/web`.
3. Run backend `pytest` and frontend `tsc --noEmit`, `npm run lint`, and `npm run build` before opening a Pull Request.
4. Never commit `.env`, `.env.local`, or secret keys.

---

## 📄 License

No `LICENSE` file is currently present in this repository. A license (such as MIT or Apache-2.0) should be added before open-source distribution.

---

## 👤 Author & Credits

- **Author:** Samiksha Yesade ([GitHub](https://github.com/YesadeSamiksha))
- **AI Models:** Powered by [Sarvam AI](https://www.sarvam.ai/) (`sarvam-105b`, `mayura:v1`, `saaras:v4`, `bulbul:v4-flash`)
