# Seva Setu AI: website (`apps/web`)

The Next.js app for Seva Setu AI: customer portal, agent inbox, admin dashboard and the embeddable chat widget.

```powershell
npm install
Set-Content .env.local "NEXT_PUBLIC_API_BASE_URL=http://localhost:8000"
npm run dev
```

Open http://localhost:3000. The server in [`apps/api`](../api) must be running too.

| Page | What it is for |
|---|---|
| `/widget` | Customer chat, no login |
| `/login`, `/register` | Sign in, or create a customer account |
| `/customer/dashboard` | Complaints, AI chat and voice |
| `/employee/dashboard` | Shared inbox for support agents |
| `/admin/dashboard` | Complaint trends and the widget code to copy |

**Optional demo buttons.** The login page shows one-click demo sign-ins when these are set in the deployment settings. Use demo-only accounts, because the browser can read these values. Never commit them.

- `NEXT_PUBLIC_DEMO_EMPLOYEE_EMAIL`, `NEXT_PUBLIC_DEMO_EMPLOYEE_PASSWORD`
- `NEXT_PUBLIC_DEMO_ADMIN_EMAIL`, `NEXT_PUBLIC_DEMO_ADMIN_PASSWORD`

See the [main README](../../README.md) for the full project.
