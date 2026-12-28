# Seva Setu AI

**From Customer Complaints to Intelligent Resolutions** — an AI-first, multilingual customer support platform and embeddable no-login chat widget built for fast-growing startups.

## Demo Video (Hinglish · 1080p)

- **Watch Demo Video:** [Seva Setu AI — Animated Product Demo (Google Drive)](https://drive.google.com/file/d/1nx3Yp2X9GiQbX1e3QHCuctMOdLGlX76V/view?usp=drivesdk)

> Covers the full flow in ~60 seconds (voiced with **Sarvam AI `bulbul:v4-flash` / `shubh_enhi_ads`**): **5 → 2 Agents problem/solution**, **1-line no-login embeddable widget**, **Sarvam AI multilingual chat & live voice**, **AI → Human Agent handoff**, and **Admin Command Center**.

---

## Key Features

- **No-Login Embeddable Chat Widget (`/widget` & `public/widget.js`)**
  - Drop a single script onto any website; visitors enter **Name & Email** once and are automatically remembered on return.
  - Topic chips (`Warranty`, `Refund Issue`, `Order Tracking`, `Billing / Invoice`, `Talk to Agent`), past ticket switcher, and 5-second live polling for agent replies.
- **Multilingual AI & Voice (`Sarvam AI`)**
  - Supports **English, Hindi, Marathi, Tamil, and Bengali** via **Sarvam 105B** chat, **Mayura v1** translation, and **Saaras v4** live speech-to-text with waveform recording UI.
- **Live Shared Employee Queue & AI Copilot (`/employee/dashboard`)**
  - Incoming widget tickets auto-appear for agents, with one-click **AI Draft**, **Send Live Reply** (auto-assigns unassigned tickets and syncs directly to the widget), and **Resolve & Email Summary** (queues a customer resolution notification + audit log).
- **Admin Command Center (`/admin/dashboard`)**
  - Interactive **Complaint Trends** (`recharts`), **Ticket Category Distribution**, **Employee Workload**, and a one-click copyable **Embed Widget Snippet**.

## Embed on Any Website

```html
<script src="http://localhost:3000/widget.js" data-widget-url="http://localhost:3000/widget" async></script>
```

---

## Tech Stack

- **Frontend:** Next.js 16, React 19, TypeScript, Tailwind CSS v4, Motion (`framer-motion`), Recharts, Sonner
- **Backend:** FastAPI, Async PyMongo, Pydantic v2, Argon2id + JWT RBAC
- **Database:** MongoDB (local or Atlas)
- **AI & Voice:** Sarvam AI (`sarvam-105b`, `mayura:v1`, `saaras:v4`, `bulbul:v4-flash`)

## Project Structure

```text
apps/
├── api/   # FastAPI backend (auth, customer, employee, admin, public widget APIs)
└── web/   # Next.js frontend (landing, auth, /widget, public/widget.js, role dashboards)
```

## Quick Start

### 1. Backend (`apps/api`)
```powershell
cd apps/api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Set MONGODB_URI, JWT_SECRET_KEY, and SARVAM_API_KEY in .env
uvicorn app.main:app --reload --port 8000
```
- Docs: `http://localhost:8000/docs`
- Health: `http://localhost:8000/health/db`

### 2. Frontend (`apps/web`)
```powershell
cd apps/web
npm install
npm run dev
```
- App: `http://localhost:3000`
- No-login Widget: `http://localhost:3000/widget`

## Running Tests

```powershell
cd apps/api
.\.venv\Scripts\python.exe -m pytest -v
```
