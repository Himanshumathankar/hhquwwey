# HealthHack 2027 – Participant Support & Query Management Portal

A production-ready, centralised support and ticket management platform for **HealthHack 2027** built with **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS**, **PostgreSQL**, and **Prisma ORM**.

The portal replaces scattered WhatsApp/email/Google Form support channels with two dedicated interfaces:
- **Participant Support Portal** (`/`, `/access/*`, `/dashboard`, `/tickets/*`, `/faq`, `/help`)
- **Admin & Support Team Management Portal** (`/admin/*`)

---

## Key Features

### Participant Portal
- **Two Access Flows**:
  - **With Team ID** (`/access/team-id`): Self-reported Team ID (no external validation, stored internally as `UNVERIFIED`).
  - **Without Team ID** (`/access/no-team-id`): Email + team name (no OTP, no Google Forms validation, stored internally as `UNVERIFIED`).
- **Recovery Key Security**: Every new profile receives a one-time Recovery Key (`HH27-REC-XXXX-XXXX-XXXX`) stored as an HMAC-SHA256 hash. Knowing a Team ID or email alone cannot expose another participant's ticket history on a new device (`/access/restore`).
- **Dashboard**: 6 real-time status summary cards, unread support reply indicators, search & filter by Ticket ID/category/status/date, desktop table & mobile card layouts, and healthcare-tech empty states.
- **Ticket Creation**: All 15 categories, team leader status, auto-saved local draft, live FAQ suggestions, up to 3 validated attachments (PNG/JPG/JPEG/PDF, max 10 MB each), double-submit idempotency protection, atomic `HH27-SUP-000001` Ticket ID generation, and animated submission confirmation screen.
- **Zero Email Notifications**: No email, SMS, or WhatsApp notifications are generated anywhere in the application.

### Admin & Support Team Portal
- **RBAC & Security**: 4 system roles (`Super Admin`, `Support Manager`, `Support Agent`, `Read-Only Viewer`), granular permissions enforced on every backend route, bcrypt password hashing, rate-limited login, and append-only `AuditLog`.
- **Operations Overview**: 10 real-time KPI cards, Recharts visualizations, overdue (>3 hours) monitoring, and recent activity feed.
- **Ticket Workspace**: Table View (customizable columns), Kanban Board View, Split-pane Inbox View, global search, advanced filters, saved filter presets, bulk actions, and CSV/Excel (`.xlsx`) exports.
- **3-Column Ticket Details**: Left ticket navigation, centre conversation with distinct **Public Reply** vs **amber-tinted Private Internal Note** editor, and right properties/SLA monitor/verification control/tags/duplicate linking/history.

---

## Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm install
npx prisma generate
```

### 2. Configure Environment
Copy `.env.example` to `.env` and adjust values as needed:
```bash
cp .env.example .env
```

### 3. Start PostgreSQL
Either start a PostgreSQL 16 instance (e.g. via Docker) and run:
```bash
npx prisma migrate deploy
```
Or, if Docker is not running, start the included local PGlite PostgreSQL server:
```bash
npx tsx scripts/local-pg.ts
```

### 4. Create Admin Account & Seed Sample Data
Create a Super Admin account:
```bash
npx tsx scripts/create-admin.ts --email admin@healthhack.org --name "Super Admin" --password "YourStrongPassword123!" --role super-admin
```
Or seed sample development data (4 role accounts + sample participants/tickets):
```bash
npm run db:seed
```

### 5. Run the Application
```bash
npm run dev
```
- Participant Portal: http://localhost:3000
- Admin Portal: http://localhost:3000/admin/login

---

## Docker & Coolify Deployment

The repository includes a multi-stage `Dockerfile` (`output: "standalone"`) and `docker-compose.yml` with **PostgreSQL 16** and **MinIO** (S3-compatible object storage).

```bash
# 1. Set production secrets in .env (SESSION_SECRET, POSTGRES_PASSWORD, S3_SECRET_KEY)
docker compose up -d --build

# 2. Run database migrations inside the app container or from host
npx prisma migrate deploy

# 3. Bootstrap initial Super Admin
npx tsx scripts/create-admin.ts --email admin@healthhack.org --name "Super Admin" --password "<STRONG_PASSWORD>"
```

### Database Backup & Recovery
```bash
# Backup PostgreSQL
docker compose exec postgres pg_dump -U healthhack healthhack_support > backup_$(date +%Y%m%d_%H%M%S).sql

# Restore PostgreSQL
cat backup_file.sql | docker compose exec -T postgres psql -U healthhack -d healthhack_support
```

---

## API Overview

| Group | Endpoints |
| :--- | :--- |
| **Health & Public** | `GET /api/health`, `GET /api/categories`, `GET /api/faqs`, `GET /api/settings/public` |
| **Participant Auth** | `POST /api/participant/access/team-id`, `POST /api/participant/access/no-team-id`, `POST /api/participant/access/restore`, `GET /api/participant/me`, `POST /api/participant/logout` |
| **Participant Tickets** | `GET/POST /api/participant/tickets`, `GET /api/participant/tickets/[id]`, `POST /api/participant/tickets/[id]/messages`, `POST /api/participant/tickets/[id]/reopen` |
| **Attachments** | `GET /api/attachments/[id]` (strict ownership / admin RBAC check) |
| **Admin Auth** | `POST /api/admin/auth/login`, `POST /api/admin/auth/logout`, `GET /api/admin/auth/me` |
| **Admin Operations** | `GET /api/admin/overview`, `GET /api/admin/analytics`, `GET /api/admin/export`, `GET/PATCH /api/admin/notifications` |
| **Admin Tickets** | `GET /api/admin/tickets`, `POST /api/admin/tickets/bulk`, `GET/PATCH /api/admin/tickets/[id]`, `POST /api/admin/tickets/[id]/claim`, `POST /api/admin/tickets/[id]/messages`, `GET/POST/DELETE /api/admin/saved-filters` |
| **Admin Governance** | `GET /api/admin/participants`, `PATCH /api/admin/participants/[id]/verify`, `GET/POST /api/admin/users`, `PATCH /api/admin/users/[id]`, `GET/PATCH /api/admin/roles`, `GET/POST /api/admin/departments`, `GET/POST/PATCH /api/admin/categories`, `GET/POST/PATCH/DELETE /api/admin/faqs`, `GET /api/admin/audit-logs`, `GET/PATCH /api/admin/settings` |

---

## Security Architecture

- **Sessions**: HTTP-only, `SameSite=Lax` cookies storing opaque random tokens whose HMAC-SHA256 hashes are persisted in `participant_sessions` and `admin_sessions`.
- **IDOR Prevention**: Every participant ticket, message, and attachment query filters by `participantId = session.participant.id` on the server.
- **Internal Note Isolation**: Participant endpoints explicitly filter `visibility: "PUBLIC"` and scrub admin identities to `"HealthHack Support Team"`.
- **Attachment Safety**: Validates file extension, MIME type, magic bytes (`PNG`, `JPEG`, `PDF`), and 10 MB size limit; stored privately outside `public/`.
- **Security Headers**: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.

---

## Testing

Ensure the PostgreSQL database is running (e.g. `npx tsx scripts/local-pg.ts`), then run:
```bash
npm test
```
The Vitest suite in `tests/support-portal.test.ts` verifies participant access, recovery keys, atomic Ticket ID generation, idempotency, ownership & internal note privacy, concurrency-safe claiming, status transitions, attachment magic-byte validation, password hashing, audit logging, and RBAC boundaries.
