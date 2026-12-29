# PassMate 🎓

**Smart Hostel Gate Pass Management System** — a full-stack web app for colleges to digitise the student gate pass process with role-based access, parent magic-link approval, QR-code gate verification, and real-time tracking.

![React](https://img.shields.io/badge/React-19-blue?logo=react) ![TypeScript](https://img.shields.io/badge/TypeScript-6-blue?logo=typescript) ![Vite](https://img.shields.io/badge/Vite-8-purple?logo=vite) ![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-orange?logo=firebase) ![Vercel](https://img.shields.io/badge/Vercel-Serverless-black?logo=vercel) ![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-06B6D4?logo=tailwindcss)

---

## ✨ Features

### 🎓 Student Portal
- Dashboard with active pass hero card, live status and QR code
- Guided request form (details, reason & time window, review)
- Shareable parent approval link sent via WhatsApp, SMS, email, or the native share sheet
- Real-time status timeline: awaiting parent → awaiting warden → approved / rejected / active / returned
- Full-screen QR code at the gate once approved; automatic parent link regeneration if a page is refreshed

### 👨‍👩‍👧 Parent Approval (No Login Required)
- Single-use, unguessable token stored server-side in Firestore (`pass_secrets/{passId}`)
- Parent opens `/parent/approve/:id?token=…`, reviews the request, and approves or declines with an optional note
- Token is atomically consumed on response; expired, already-used and already-responded links show clear states
- Direct client-side approval of passes is disabled in Firestore rules — the backend transaction is the only write path

### 🏫 Warden Portal
- Priority queue with pending, parent-approved, approved, rejected and all tabs
- Detail panel with parent decision, parent note and warden note
- Explicit confirmation when approving a request whose parent has not yet responded (override is allowed, but never silent)
- Emergency override that issues an immediately-approved pass with a full audit trail
- Student directory scoped to the warden's hostel with pass counts, late-return counts and suspension status
- `parent_rejected` requests are surfaced and cannot be approved through the normal queue

### 🔐 Security Guard Module
- Mobile-first interface for tablets/phones at the gate
- Live camera QR scanning using the browser `BarcodeDetector` API, with torch support where available
- Accepts `passmate:<id>`, full pass links, legacy IDs and raw Firestore IDs
- Falls back to manual Pass ID lookup when the camera or browser API is unavailable
- Hold-to-confirm exit and entry marking, automatic late-return detection and violation logging
- Invalid-pass page with reason, student details and one-tap "Report to Warden" incident logging

### 🛡️ Admin Portal
- Live analytics computed from Firestore: KPIs, 7-day request trend, status breakdown, top reasons, and students currently outside
- User management across students, wardens, guards, parents and pending invites
- Phone-number invite onboarding: admins pre-create an `invites/{E.164}` document with role/name/hostel; the invite is consumed on the invitee's first OTP sign-in
- Suspend / reactivate accounts, edit profiles
- Violation reports derived from late returns, with "Notify Parent" (email or WhatsApp) and suspend actions
- Audit log viewer with search, action filter and CSV export
- System configuration stored in Firestore (`settings/general`)

### 🔔 Real-time Notifications
- Role-aware notification bell derived from live pass data (pending parent shares, parent decisions, approvals, overdue returns)
- Read state persisted per user in the browser

---

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 8 |
| Styling | Tailwind CSS v3, custom design tokens |
| State | Zustand |
| Auth | Firebase Phone Authentication (OTP) |
| Database | Cloud Firestore (real-time listeners, security rules) |
| Serverless API | Vercel Function (`api/[...slug].mjs`) running Express + Firebase Admin |
| Charts | Recharts |
| Icons | Lucide |

> The legacy PostgreSQL/Supabase backend (`api/_backend` + root `package.json`) still ships for backwards compatibility, but the app is fully functional in **Firestore-only mode**. If no SQL connection string is configured, legacy SQL-backed endpoints respond with `503 SQL_UNAVAILABLE` while the parent magic-link endpoints keep working.

---

## 🚀 Getting Started

### 1. Clone the repository
```bash
git clone https://github.com/Harshaghera111/Passmate.git
cd Passmate
```

### 2. Configure Firebase
1. Create a Firebase project and add a **Web app**.
2. Enable **Authentication → Sign-in method → Phone**.
3. Create a **Cloud Firestore** database.
4. Deploy the security rules from this repository:
   ```bash
   firebase deploy --only firestore:rules
   ```
   (or paste the contents of `firestore.rules` into Firebase Console → Firestore → Rules).
5. Add your local/production domains under **Authentication → Settings → Authorized domains**.

### 3. Configure the frontend
```bash
cd frontend
cp .env.example .env
```
Fill in the `VITE_FIREBASE_*` values from Firebase Console → Project settings → Your apps.

Optional variables:

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Base URL of the deployed API (e.g. `https://your-app.vercel.app`). Optional in production: the app defaults to same-origin `/api` (the Vercel function) and to `http://localhost:3001/api` during local dev. Set it only when the API runs on a different origin. |
| `VITE_DEMO_PHONE` | Pre-fills the demo phone number on the login page. Leave empty in production. |

Install and run the frontend:
```bash
npm install
npm run dev
```
Open **http://localhost:5173**.

### 4. Run the API locally (optional)
The parent approval link flow is served by the Express app in `backend/`.

```bash
cd backend
cp .env.example .env   # add your Firebase Admin credentials
npm install
node index.js          # http://localhost:3001
```

Server environment variables (required for parent magic links):

| Variable | Purpose |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT_KEY` | Full service-account JSON on one line, **or** |
| `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` (+ optional `FIREBASE_PROJECT_ID`) | Individual service-account fields, **or** |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to a service-account JSON file |
| `APP_URL` | Public origin used to build parent approval links (e.g. `https://passmate.vercel.app`) |
| `SUPABASE_DB_URL` / `DATABASE_URL` | Optional. Only for legacy SQL-backed routes. |

### 5. Deploy to Vercel
Deploy the **repository root** (not the `frontend/` folder). The root `vercel.json` builds the frontend from `frontend/` and bundles `api/[...slug].mjs` as a serverless function.

Set these environment variables in Vercel:

- **Frontend build**: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, and optionally `VITE_API_URL`
- **Serverless function**: Firebase Admin credentials (see table above), `APP_URL` (your production URL), and optionally `SUPABASE_DB_URL`
- Make sure your production domain (and any preview URLs) are listed under Firebase Auth → Authorized domains, and that the API's CORS allow-list accepts it (`*.vercel.app` and `APP_URL` are allowed by default).

---

## 🔑 Demo Accounts

Demo mode is only available for the whitelisted phone numbers below. No invite is required for them, and the accounts share the seeded demo profiles (`Cauvery Boys Hostel`).

| Role | Mobile | Notes |
|---|---|---|
| Student | `7620981982` | Default demo student (set `VITE_DEMO_PHONE=7620981982` to pre-fill) |
| Student | `9845012345` | Demo student — USN `1DS22CS042` |
| Warden | `9845001234` | Demo warden |
| Guard | `9900012345` | Demo security guard |
| Admin | `9000000001` | Demo administrator |
| Parent | `9000000002` | Demo parent phone (used by the seeded student profile) |

> To sign in with OTP `123456`, add each phone number under **Firebase Console → Authentication → Sign-in method → Phone → Test phone numbers**. Real numbers receive a real SMS OTP instead.

### Onboarding real users (production)
Demo phone numbers are treated as demo accounts by both the app and `firestore.rules` (`isDemoCaller`), so they bypass the invite requirement and can switch roles. Keep that whitelist in sync with the `isDemoCaller()` list in `firestore.rules`, and remove the numbers you don't want in production from both places.

To onboard real staff users:

1. Sign in as an admin.
2. Go to **Users → Invite User**, pick a role, and enter the person's 10-digit mobile number.
3. Share the generated invite message via WhatsApp or copy it.
4. The invitee signs in with that phone number and OTP; the invite is consumed and the account is created with the assigned role/name/hostel.

Staff roles (warden, guard, admin) **require** an invite. Students and parents can self-register on first OTP sign-in without an invite (they complete their profile afterwards), while an invite lets an admin pre-fill their name, hostel, USN and room. Admins can suspend or reactivate any account from **Users** or **Violations**; suspended accounts are signed out and blocked at login.

---

## 🔄 Request Lifecycle

```
Student creates request        → status: pending, parentApproved: null
  └─ Student shares parent link (single-use token in pass_secrets/{id})
       ├─ Parent approves      → status: parent_approved
       │    └─ Warden approves  → status: approved
       │         └─ Guard scans at exit → status: active (exitTime recorded)
       │              └─ Guard scans at entry → status: returned (isLate if past expectedReturn)
       └─ Parent declines      → status: parent_rejected (normal approval blocked)

Warden may still approve a pending request without parent approval after an explicit
confirmation prompt. Wardens can also issue an emergency pass directly
(`createEmergencyPass` → status: approved, emergencyOverride: true).
```

QR payloads encode `passmate:<passId>`. The gate scanner also accepts full pass URLs and raw pass IDs.

---

## 📁 Project Structure

```
passmate/
├── api/                         # Vercel serverless API (repo-root deployment)
│   ├── [...slug].mjs            # Express app + CORS + SQL-unavailable guards
│   └── _backend/
│       ├── firebaseAdmin.js     # Firebase Admin init (service account / env vars)
│       ├── db.js                # Optional legacy PostgreSQL layer
│       ├── middleware/auth.js   # JWT auth for legacy routes
│       ├── routes/              # auth, passes (magic-link tokens), users, admin
│       └── utils/seed.js
├── backend/                     # Local Express dev server (same API code)
├── frontend/
│   └── src/
│       ├── components/ui/       # Design-system components (NotificationBell, …)
│       ├── layouts/             # AppShell, Sidebar, TopBar, MobileNav
│       ├── lib/api.ts           # Authenticated fetch wrapper (Firebase ID token)
│       ├── pages/               # student/, warden/, guard/, admin/, parent/
│       ├── routes/              # ProtectedRoute (role/profile/suspension guards)
│       ├── services/
│       │   ├── authService.ts   # OTP login, invites, demo profiles, suspend check
│       │   ├── passService.ts   # Pass CRUD, approvals, gate actions, audit, CSV
│       │   └── userService.ts   # Users, invites, settings, audit log queries
│       ├── store/               # Zustand auth store
│       └── utils/passUtils.ts   # Labels, QR parsing, share-link builders
├── firestore.rules              # Firestore security rules
├── vercel.json                  # Root deployment configuration
├── package.json                 # Serverless API dependencies
└── README.md
```

---

## 🗂 Key API Endpoints

The parent magic-link flow (works in Firestore-only mode):

```
POST  /api/passes/:id/parent-token     → Authenticated student creates/reuses parent link (200/201)
GET   /api/passes/parent/:id?token=…   → Public parent view of the request
PATCH /api/passes/:id/parent-approve   → Public parent approve/reject (single-use atomic token)
```

Legacy SQL-backed routes (return `503 SQL_UNAVAILABLE` when no SQL database is configured):

```
POST  /api/auth/login                  → Initiate OTP login
POST  /api/auth/verify-otp             → Verify OTP → receive JWT
GET   /api/passes                      → List passes (role-filtered)
POST  /api/passes                      → Student creates new request
PATCH /api/passes/:id/warden-approve   → Warden approval
PATCH /api/passes/:id/warden-reject    → Warden rejection
PATCH /api/passes/:id/scan-exit        → Guard marks exit
PATCH /api/passes/:id/scan-entry       → Guard marks entry + late check
GET   /api/passes/verify/:passId       → Verify scan
GET   /api/admin/analytics             → KPIs + chart data
GET   /api/admin/logs                  → Audit log
GET   /api/admin/violations            → Violation report
```

The app itself reads and writes pass, user, invite, settings and audit data directly through the Firebase SDK; Firestore rules enforce role- and hostel-scoped access.

---

## 🗄 Firestore Data Model

| Collection | Purpose |
|---|---|
| `users/{uid}` | Profile, role, hostel, `profileComplete`, `suspended`, parent contact |
| `passes/{passId}` | Gate pass record + approval/guard audit timestamps |
| `pass_secrets/{passId}` | Server-only parent token + `parentTokenUsed` flag |
| `invites/{E.164 phone}` | Pending onboarding invites (role, name, USN, room, hostel) |
| `audit_logs/{logId}` | Append-only activity trail (pass, emergency, suspension, invite, settings) |
| `settings/general` | Admin-configurable policy values |

---

## 📄 License

MIT License
