<div align="center">

# Seva Setu AI

**Multilingual AI-Powered Customer Support, Intelligent Ticket Routing & Workforce Intelligence Platform**

[![Live Application](https://img.shields.io/badge/Live%20App-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://sevasetu-connect.vercel.app/)
[![Demo Video](https://img.shields.io/badge/Demo%20Video-Google%20Drive-4285F4?style=for-the-badge&logo=googledrive&logoColor=white)](https://drive.google.com/file/d/1nx3Yp2X9GiQbX1e3QHCuctMOdLGlX76V/view)
[![GitHub Repo](https://img.shields.io/badge/Repository-SevaSetu--AI-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/YesadeSamiksha/SevaSetu-AI)

[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.3-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.10.8-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![MongoDB Atlas](https://img.shields.io/badge/MongoDB%20Atlas-PyMongo%20Async-47A248?style=flat-square&logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)
[![Sarvam AI](https://img.shields.io/badge/AI-Sarvam%20AI-6366F1?style=flat-square)](https://www.sarvam.ai/)
[![Render](https://img.shields.io/badge/Backend-Render-46E3B7?style=flat-square&logo=render&logoColor=black)](https://render.com/)

</div>

Seva Setu AI is a full-stack, multilingual customer support and intelligent ticket routing platform built for Indian-language customer service teams. It combines a **Next.js 16** web portal and embeddable no-login support widget with a **FastAPI** backend, **MongoDB Atlas** persistence, and **Sarvam AI** (`sarvam-105b`, `mayura:v1`, `saaras:v4`, `bulbul:v4-flash`) for automated complaint triage, multilingual chat, UI localization, and voice interaction.

---

## Live Demo & Video Demonstration

| Resource | Link | Notes |
|---|---|---|
| **Live Application** | [https://sevasetu-connect.vercel.app/](https://sevasetu-connect.vercel.app/) | Hosted on Vercel (frontend) + Render (backend) |
| **Demo Video (View)** | [Watch Full Demo on Google Drive](https://drive.google.com/file/d/1nx3Yp2X9GiQbX1e3QHCuctMOdLGlX76V/view) | Walkthrough of customer, employee, and AI features |
| **Demo Video (Preview URL)** | [Open Google Drive Preview Player](https://drive.google.com/file/d/1nx3Yp2X9GiQbX1e3QHCuctMOdLGlX76V/preview) | Direct preview player link (fallback if embed is unavailable) |

> **Note:** GitHub Markdown strips external `<iframe>` embeds for security, so inline Google Drive playback is not rendered directly inside `README.md`. Use either link above to watch the demo video.

---

## Table of Contents

- [Problem Statement](#problem-statement)
- [Our Solution](#our-solution)
- [Key Features](#key-features)
- [Application Workflow](#application-workflow)
- [System Architecture](#system-architecture)
- [Technology Stack](#technology-stack)
- [AI Integrations](#ai-integrations)
- [Project Structure](#project-structure)
- [Installation & Local Setup](#installation--local-setup)
- [API Documentation](#api-documentation)
- [Testing & Quality Assurance](#testing--quality-assurance)
- [Deployment](#deployment)
- [Security & Privacy](#security--privacy)
- [Future Enhancements](#future-enhancements)
- [Contributing](#contributing)
- [License & Acknowledgements](#license--acknowledgements)
- [Contact](#contact)

---

## Problem Statement

Customer support operations across India face recurring bottlenecks:
- **Language Barriers:** Customers often prefer communicating in regional languages (such as Hindi, Marathi, Tamil, or Bengali) by text or voice, while support teams and internal tools default to English.
- **Manual Triage & Misrouting:** Unstructured complaints require manual reading to determine category, urgency, required skills, and language fit, delaying first response.
- **Fragmented Context:** Support agents waste time piecing together chat transcripts, order references, and internal investigation notes without leaking internal notes to customers.
- **Uncontrolled AI Spend:** Naive LLM and speech integrations can trigger redundant translation, retry, or TTS requests on every render or click.

---

## Our Solution

Seva Setu AI unifies customer self-service, automated AI triage, skill/language-aware agent assignment, and cost-controlled Sarvam AI orchestration in a single architecture:
- **Customers** can submit complaints, converse with a multilingual AI assistant, use voice input (STT) and audio playback (TTS), switch full dashboard UI language, and track ticket updates—or use the **no-login support widget** (`/widget`).
- **Support Employees** receive automatically routed tickets matched on active status, availability, remaining capacity, skills, qualifications, and language proficiency, alongside a **Live Shared Queue**, AI Copilot drafts, customer-visible replies, and **employee-only internal notes**.
- **Centralized Sarvam Control Layer** enforces daily global/per-user/operation budgets, per-IP widget rate limits, persistent translation caching, per-user TTS audio caching, and privacy-safe usage telemetry.

---

## Key Features

### Customer Portal (`/customer/dashboard`) — Implemented
- **Real-Time Ticket Management:** Create complaints (`POST /api/v1/customer/tickets`), search/filter by status (`In Progress`, `Pending`, `Resolved`), and track ticket lifecycle across all 6 backend statuses (`open`, `assigned`, `in_progress`, `pending`, `resolved`, `closed`).
- **Multilingual AI Support Chat (`CustomerChatModal`):** Dual language preferences (`preferred_language` for replies and `spoken_language` for input), persistent ticket-scoped conversation history, and retry-safe message sending.
- **Full Dashboard UI Localization:** Dynamic Sarvam `mayura:v1` batch translation with versioned `localStorage` and MongoDB caching (`POST /api/v1/customer/translate-ui`) across English, Hindi, Marathi, and additional capability-verified Indian languages.
- **Voice Input & Audio Playback:** Browser microphone recording (`saaras:v4` STT) and per-message **Listen / Stop** audio synthesis (`bulbul:v4-flash` TTS) with client-side replay caching and single-active-audio control.
- **Profile & Notifications:** Persisted profile/language settings and notification bell dropdown with mark-as-read support.

### No-Login Support Widget (`/widget` & `public/widget.js`) — Implemented
- **Guest Identification & Ticket Lookup:** Visitors identify by name and email (`POST /api/v1/widget/identify`) to view past tickets or start a new conversation without registration.
- **AI Chat, Voice STT & Human Escalation:** Guest chat (`POST /api/v1/widget/chat`) creates/resumes tickets in MongoDB, detects escalation intent (`needs_human`), and supports voice transcription (`POST /api/v1/widget/voice/transcribe`) with per-IP rate limiting.
- **Embeddable Script:** Drop-in floating launcher script ([`apps/web/public/widget.js`](apps/web/public/widget.js)) for external sites.

### Employee Workspace (`/employee/dashboard`) — Implemented
- **Intelligent Auto-Assignment & Queue:** Deterministic routing ([`assignment.py`](apps/api/app/services/assignment.py)) filters strictly on `is_active`, `is_available`, remaining capacity, mandatory qualifications, and required skills before scoring department, language proficiency, and workload headroom.
- **Live Shared Queue (`LiveQueuePanel`):** 6-second polling view of assigned and unassigned open tickets with **AI Draft** generation, auto-claim on reply, **Resolve & Email Summary**, and **employee-only Internal Notes** (`GET/POST /api/v1/employee/tickets/{id}/notes`).
- **Routing Profile & Activity:** Employees manage department, skills, qualifications, languages, availability, and capacity (`EmployeeProfileModal`) without ability to escalate role/permissions.

### Admin Command Center (`/admin/dashboard`) & Backend Admin APIs — Partially Connected
- **Implemented Backend (`/api/v1/admin/*`):** KPI overview, complaint trend and category aggregations, ticket reassignment, SLA policy CRUD, employee activation toggles, and audit logs.
- **Frontend UI Status:** `/admin/dashboard` provides the live **Widget Embed Snippet** (`EmbedWidgetCard`), while `ComplaintTrendsChart` and `TicketCategoryCard` currently render empty `[]` placeholders rather than live `/api/v1/admin/*` analytics.
- **Forgot Password (`/forgot-password`):** UI page only; email reset-token delivery is not implemented.

---

## Application Workflow

```mermaid
flowchart LR
    C["Customer / Guest (/customer/dashboard or /widget)"] -->|"Submit Complaint or AI Chat"| API["FastAPI Backend"]
    API -->|"Classify & Extract Skills/Priority"| TRIAGE["Sarvam AI Triage (sarvam-105b + Fallback)"]
    TRIAGE -->|"Persist Ticket (UTC)"| DB[("MongoDB Atlas")]
    API -->|"Eligibility & Scoring"| ASSIGN["Assignment Engine"]
    ASSIGN -->|"Match Skills, Qualifications, Language, Capacity"| EMP["Employee Workspace (/employee/dashboard)"]
    EMP -->|"Internal Notes (Employee-Only)"| DB
    EMP -->|"Public Reply & Status Update"| API
    API -->|"Localized Reply & Notification"| C
```

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend (Next.js 16 + React 19 + Tailwind CSS 4)"]
        WEB["Customer, Employee & Admin Portals"]
        WIDGET["Public Support Widget (/widget & widget.js)"]
    end

    subgraph Backend["Backend (FastAPI + Python 3.10 + Pydantic v2)"]
        ROUTES["Auth, Customer, Employee, Admin, Widget & Ops Routes"]
        CTRL["SarvamControlService (Budgets, Rate Limits, Caches, Usage Logs)"]
        SERVICES["AssignmentEngine, Triage, Chat, Translation & Speech Services"]
    end

    subgraph External["Data & AI Services"]
        MONGO[("MongoDB Atlas (PyMongo AsyncMongoClient)")]
        SARVAM["Sarvam AI APIs (sarvam-105b, mayura:v1, saaras:v4, bulbul:v4-flash)"]
    end

    WEB -->|"HTTPS + JWT Bearer"| ROUTES
    WIDGET -->|"HTTPS + Per-IP Rate Limit"| ROUTES
    ROUTES --> CTRL
    CTRL --> SERVICES
    ROUTES --> MONGO
    CTRL --> MONGO
    SERVICES -->|"api-subscription-key (Server-Side Only)"| SARVAM
```

---

## Technology Stack

| Layer | Technologies & Verified Versions |
|---|---|
| **Frontend** | Next.js `16.5.3`, React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`, `lucide-react`, `motion`, `sonner`, `recharts` |
| **Backend** | Python `3.10.8`, FastAPI (`>=0.115.0`), Uvicorn (`>=0.32.0`), Pydantic v2 / `pydantic-settings` (`>=2.6.0`), `httpx2` (`>=0.27.0`) |
| **Database** | MongoDB Atlas via PyMongo `AsyncMongoClient` (`>=4.10.0`, `tz_aware=True`) |
| **Security & Auth** | `PyJWT` (`>=2.10.0`, HS256), `argon2-cffi` (`>=23.1.0`, Argon2id), `python-multipart` |
| **AI Services** | Sarvam AI (`sarvam-105b`, `mayura:v1`, `saaras:v4`, `bulbul:v4-flash`) |
| **Testing & Tooling** | `pytest` (`>=8.3.0`), `pytest-asyncio` (`>=0.24.0`), ESLint `10`, TypeScript `tsc`, Playwright (local E2E) |
| **Hosting** | Vercel (Frontend), Render (Backend), MongoDB Atlas (Database) |

---

## AI Integrations

All Sarvam AI requests are executed server-side via [`apps/api/app/services/ai/`](apps/api/app/services/ai/) so API credentials never reach the browser. Language capabilities are exposed to the frontend via `GET /api/v1/customer/languages` ([`languages.py`](apps/api/app/services/ai/languages.py)) covering 11 Indian languages (`en`, `hi`, `mr`, `ta`, `te`, `bn`, `kn`, `ml`, `gu`, `pa`, `od`).

| Capability | Sarvam Model | Purpose in Seva Setu AI | Cost & Reliability Controls |
|---|---|---|---|
| **Conversational AI & Triage** | `sarvam-105b` | Customer chat replies, complaint classification (`triage.py`), Employee Copilot drafts | Bounded history (`8` turns) & input (`2000` chars), triage response cache, no status retries on billable chat |
| **Translation** | `mayura:v1` | Batch UI localization (`/translate-ui`) and optional reply translation | Newline-packed batching, L1 memory + MongoDB cache + browser `localStorage` cache, skips `en -> en` |
| **Speech-to-Text (STT)** | `saaras:v4` | Customer & widget voice message transcription | Rejects empty audio and >10 MB uploads before calling Sarvam |
| **Text-to-Speech (TTS)** | `bulbul:v4-flash` | Explicit **Listen** playback of AI responses (`audio/wav`) | User-triggered only, per-user scoped MongoDB + browser audio cache |

---

## Project Structure

```text
SevaSetu-AI/
├── apps/
│   ├── api/                          # FastAPI backend
│   │   ├── .env.example              # Backend environment template (safe placeholders)
│   │   ├── .python-version           # Pinned Python 3.10.8
│   │   ├── requirements.txt          # Python dependencies
│   │   ├── app/
│   │   │   ├── main.py               # FastAPI app, CORS, lifespan, router mounting
│   │   │   ├── core/                 # Config settings & Argon2/JWT security
│   │   │   ├── db/                   # AsyncMongoClient manager, indexes, UTC serialization
│   │   │   ├── models/               # Pydantic document models (user, ticket, message, etc.)
│   │   │   ├── repositories/         # MongoDB repository layer
│   │   │   ├── schemas/              # Request/response schemas
│   │   │   ├── services/             # AssignmentEngine & Sarvam AI services/control
│   │   │   └── api/
│   │   │       ├── dependencies/     # Auth, repository, and AI DI providers
│   │   │       └── routes/           # auth, customer, employee, admin, widget, health, ops
│   │   └── tests/                    # Backend pytest suite (68 tests)
│   └── web/                          # Next.js 16 frontend
│       ├── package.json
│       ├── public/widget.js          # Embeddable floating support widget script
│       └── src/
│           ├── app/                  # App Router pages (/, /login, /register, /widget, dashboards)
│           ├── components/           # Customer, Employee, Admin, Landing, Layout & UI components
│           ├── lib/                  # API clients, auth storage, i18n cache hook
│           └── types/                # Shared TypeScript interfaces
└── README.md
```

---

## Installation & Local Setup

### Prerequisites
- **Python 3.10+** (repo tested on `3.10.8`)
- **Node.js 20+** and **npm**
- **MongoDB Atlas** cluster (with your local IP allowlisted) or reachable MongoDB instance
- **Sarvam AI API key** (for live AI/translation/voice calls; backend unit tests run mocked without one)

### 1. Clone the Repository
```powershell
git clone https://github.com/YesadeSamiksha/SevaSetu-AI.git
cd SevaSetu-AI
```

### 2. Backend Setup (Windows PowerShell)
```powershell
cd apps\api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `apps/api/.env` with your local/development values. See [`apps/api/.env.example`](apps/api/.env.example) for the full list of variables:

<details>
<summary>Environment Variables Reference (from <code>apps/api/.env.example</code>)</summary>

| Variable | Required in Prod | Description |
|---|---|---|
| `APP_ENV` | Yes | `development` or `production` (strict validation in production) |
| `APP_NAME` | No | Service display name (`Seva Setu AI`) |
| `MONGODB_URI` | Yes | MongoDB connection string |
| `MONGODB_DB_NAME` | Yes | Target database name (e.g., `seva_setu_ai`) |
| `CORS_ORIGINS` | Yes | Comma-separated allowed frontend origins (no `*` with credentials) |
| `JWT_SECRET_KEY` | Yes | Random signing secret (`>= 32` chars required in production) |
| `JWT_ALGORITHM` | No | Default `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | Default `60` |
| `SARVAM_API_KEY` | Yes | Server-side Sarvam AI subscription key |
| `SARVAM_BASE_URL` | No | Default `https://api.sarvam.ai` |
| `SARVAM_CHAT_MODEL` | No | Default `sarvam-105b` |
| `SARVAM_STT_MODEL` | No | Default `saaras:v4` |
| `SARVAM_TTS_MODEL` | No | Default `bulbul:v4-flash` |
| `SARVAM_TRANSLATION_MODEL` | No | Default `mayura:v1` |
| `SARVAM_TIMEOUT_SECONDS` | No | Default `20.0` |
| `SARVAM_ENABLED`, `SARVAM_*_ENABLED` | No | Global & per-operation emergency switches (`true`/`false`) |
| `SARVAM_DAILY_GLOBAL_BUDGET`, `SARVAM_DAILY_USER_BUDGET` | No | Daily request budget caps (`2000` global, `100` per user) |
| `SARVAM_*_RATE_LIMIT` | No | Per-window operation & widget IP rate limits |
| `SARVAM_OPS_TOKEN` | No | Secret token enabling `GET /api/v1/ops/sarvam-usage` |

</details>

### 3. Frontend Setup (Windows PowerShell)
```powershell
cd ..\web
npm install
Set-Content -Path .env.local -Value "NEXT_PUBLIC_API_BASE_URL=http://localhost:8000"
```

### 4. Run Both Servers Locally
**Terminal 1 — Backend (`http://127.0.0.1:8000`):**
```powershell
cd apps\api
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**Terminal 2 — Frontend (`http://localhost:3000`):**
```powershell
cd apps\web
npm run dev
```

---

## API Documentation

When the backend is running locally, interactive OpenAPI / Swagger docs are available at **`http://127.0.0.1:8000/docs`**.

| Route Group | Prefix | Key Responsibilities |
|---|---|---|
| **Health** | `/health`, `/health/db` | Process liveness and live MongoDB ping check |
| **Auth** | `/api/v1/auth` | Customer registration (public registration enforces `customer` role), login, `/me` |
| **Customer** | `/api/v1/customer` | Profile/languages, UI batch translation, tickets, messages, AI chat, notifications, STT, TTS |
| **Employee** | `/api/v1/employee` | Routing profile, assigned & shared queue tickets, status updates, replies, internal notes, AI Copilot |
| **Widget** | `/api/v1/widget` | Public guest identification, ticket lookup, AI chat, voice STT (per-IP rate-limited) |
| **Admin** | `/api/v1/admin` | Overview KPIs, trends/category aggregations, reassignment, SLA policies, employee toggles, audit logs |
| **Operations** | `/api/v1/ops` | Privacy-safe Sarvam usage summary (`GET /api/v1/ops/sarvam-usage`, `X-Sarvam-Ops-Token` protected) |

---

## Testing & Quality Assurance

All automated checks below were executed and verified locally:

```powershell
# Backend test suite (68 tests — mocked repositories/Sarvam transport)
.\apps\api\.venv\Scripts\python.exe -m pytest apps/api/tests

# Frontend checks (run inside apps\web)
npx tsc --noEmit
npm run lint
npm run build
```

- **Backend `pytest`:** `68 passed` across auth/RBAC, customer/employee/admin/widget APIs, assignment/triage, serialization/indexes, and Sarvam cost controls.
- **Frontend:** `tsc --noEmit` (`0` errors), `npm run lint` (`0` errors), `npm run build` (`11` routes built).
- **Local E2E Verification (Playwright + MongoDB Atlas + Live Sarvam):** Verified customer registration/login, profile persistence, complaint creation & auto-assignment, notification dropdown & mark-as-read, Sarvam UI translation, chat, STT, TTS playback (`CustomerChatModal`), employee live queue replies & internal notes (`LiveQueuePanel`), customer/employee isolation, and `/widget` guest chat.

---

## Deployment

- **Frontend (Vercel):** Deployed from `apps/web` to [https://sevasetu-connect.vercel.app/](https://sevasetu-connect.vercel.app/) with `NEXT_PUBLIC_API_BASE_URL` pointing to the Render backend.
- **Backend (Render):**
  - **Root Directory:** `apps/api`
  - **Build Command:** `pip install -r requirements.txt`
  - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT` (single worker recommended while assignment locking uses process-local `asyncio.Lock`)
  - **Health Check Path:** `/health` (and `/health/db` for database connectivity checks)
- **Database:** MongoDB Atlas (`seva_setu_ai`), configured via `MONGODB_URI` and `MONGODB_DB_NAME`.

---

## Security & Privacy

- **Password & Token Security:** Passwords are hashed with **Argon2id** (`argon2-cffi`); stateless JWTs (`HS256`) enforce startup secret validation (`>= 32` chars, rejecting insecure placeholders in production).
- **Strict Role & Data Isolation:** Public `/api/v1/auth/register` creates `customer` accounts only (`employee`/`admin` rejected). Customers cannot read other customers' tickets or employee internal notes; employees only access assigned tickets (or open unassigned queue items where explicitly permitted).
- **CORS & Credential Protection:** Wildcard `*` CORS origins with credentials are rejected at startup. `SARVAM_API_KEY`, `MONGODB_URI`, and `JWT_SECRET_KEY` remain backend-only and are never logged or exposed to the frontend.
- **Privacy-Safe Telemetry:** `sarvam_usage_logs` records only operation counts, latency, token/character counts, and cache hit/miss status—never prompts, customer messages, or audio contents.

---

## Future Enhancements

*The items below are planned/potential improvements and are **not** currently implemented:*
- Wire `/admin/dashboard` analytics charts (`ComplaintTrendsChart`, `TicketCategoryCard`) and KPI/workload tables to the existing `/api/v1/admin/*` endpoints.
- Implement secure email-based password reset tokens for `/forgot-password`.
- Replace process-local assignment locking with distributed MongoDB/Redis locking for multi-worker horizontal scaling.
- Add automated TTL indexes for `sarvam_rate_limits`, `sarvam_daily_budgets`, and `sarvam_idempotency` collections.

---

## Contributing

1. Fork the repository and create a feature branch from `main` (`git checkout -b feat/your-feature`).
2. Keep changes focused and never commit `.env`, `.env.local`, credentials, or generated build artifacts.
3. Run `pytest apps/api/tests`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` before opening a Pull Request.

---

## License & Acknowledgements

- **License:** No `LICENSE` file is currently present in the repository. Add an appropriate open-source license (such as MIT or Apache-2.0) before public redistribution.
- **Acknowledgements:** Built with [Next.js](https://nextjs.org/), [FastAPI](https://fastapi.tiangolo.com/), [MongoDB Atlas](https://www.mongodb.com/atlas), and [Sarvam AI](https://www.sarvam.ai/).

---

## Contact

- **GitHub Repository:** [https://github.com/YesadeSamiksha/SevaSetu-AI](https://github.com/YesadeSamiksha/SevaSetu-AI)
- **Live Application:** [https://sevasetu-connect.vercel.app/](https://sevasetu-connect.vercel.app/)
- **Issues & Contributions:** Please open an issue or pull request on the GitHub repository.
