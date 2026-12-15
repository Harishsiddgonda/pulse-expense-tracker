# PULSE – Smart Expense Tracker

PULSE is a business expense management mobile application built for **RSR Technologies** using **React Native**, **Expo SDK 54**, **TypeScript**, **Node.js / Express**, **PostgreSQL**, **On-Device SQLite**, and optional **Google Sheets** ledger sync.

---

## Key Features

### 1. Dual Storage Modes
- **On-Device SQLite (Standalone Offline Mode)**: Built-in `expo-sqlite` database (`pulse_expenses.db`) and permanent receipt storage (`documentDirectory/receipts/`) so a standalone APK works immediately on any Android phone without requiring a server.
- **Multi-User Server Mode (Express + PostgreSQL + Google Sheets Sync)**:
  - **JWT Authentication & Roles (`Admin` / `Employee`)**: First registered user becomes `admin`; subsequent registrations become `employee`. Admins can promote/demote or disable accounts in **Settings → Team Management**.
  - **PostgreSQL Receipt Storage (`receipt_files`)**: Uploaded receipt images/PDFs are stored in PostgreSQL (`BYTEA`) and served via authenticated `GET /api/receipts/:id`, so receipts persist across cloud server restarts without requiring external S3 buckets.
  - **Automatic Google Sheets Mirror Sync**: Whenever an expense is added, edited, or deleted on any phone, the Express backend automatically pushes the change (`upsert` / `delete`) to your Google Sheet via Google Apps Script (`server/google-apps-script/Code.gs`). Admins can also run a full sync anytime from **Settings → Sync Google Sheets**.
  - **Auto-Sync on App Resume**: Returning to the app automatically refreshes expenses added by teammates.

### 2. Financial Dashboard
- Overall Expenses, Current Month, Current Week, Total Transactions, Total Projects, and Average Expense Amount.
- Project-Wise Expenses with progress bars and `%` share of overall spending.
- Payment Method Breakdown across all 7 methods (`Cash`, `UPI`, `Credit Card`, `Debit Card`, `Bank Transfer`, `Cheque`, `Other`).
- Recent Transactions with tap-to-view details.

### 3. Add, Edit, Search, Filter & Export
- Existing project quick-picks, `₹` validation, interactive calendar date picker, Payment Type & Category dropdowns, Paid By / Paid For, description, camera/gallery receipt capture & preview.
- Search, **All Team / Added by Me** filter, Project / Category / Payment Type / Date Range filters, sorting (`Newest`, `Oldest`, `Highest`, `Lowest`), and **Download CSV Report**.

---

## Folder Structure

```text
PULSE_Expense_Tracker_Antigravity/
├── mobile/                              # React Native + Expo mobile app
│   ├── app/
│   │   ├── _layout.tsx                  # Root layout & SafeAreaProvider
│   │   └── index.tsx                    # Main navigation, screens & AppState sync
│   ├── src/
│   │   ├── api.ts                       # Unified client (SQLite local / Express JWT API)
│   │   ├── localDb.ts                   # On-device SQLite + permanent receipt files
│   │   ├── constants.ts                 # Categories, payment types, date/INR helpers
│   │   ├── types.ts                     # TypeScript domain models
│   │   ├── utils/
│   │   │   ├── calculations.ts          # Dashboard & filtering/sorting logic
│   │   │   └── exportCsv.ts             # CSV report builder & native share/download
│   │   └── components/
│   │       ├── AuthScreen.tsx           # Multi-user Sign In / Create Account screen
│   │       ├── Common.tsx               # StatCard, Panel, EmptyState, Banners
│   │       ├── DatePickerModal.tsx      # Interactive calendar date picker
│   │       ├── ExpenseCard.tsx          # Transaction card with RBAC actions
│   │       ├── ExpenseDetailModal.tsx   # Full transaction & authenticated receipt viewer
│   │       ├── ExpenseFormModal.tsx     # Add / Edit expense form
│   │       ├── PickerModal.tsx          # Dropdown option sheet
│   │       ├── ProjectDetailModal.tsx   # Project summary & history modal
│   │       └── SettingsView.tsx         # Auth account, Team RBAC, Sheets sync & CSV
│   ├── tests/
│   ├── app.json
│   ├── eas.json
│   └── package.json
├── server/                              # Express REST API & PostgreSQL schema
│   ├── google-apps-script/
│   │   └── Code.gs                      # Apps Script Web App for Google Sheets sync
│   ├── tests/api.test.js                # Auth, RBAC, upload & Google Sheets tests
│   ├── .env.example
│   ├── Dockerfile
│   ├── package.json
│   ├── schema.sql                       # users, expenses, receipt_files tables
│   ├── server.js                        # Express API + JWT + RBAC + PG receipts
│   └── sheetsSync.js                    # Automatic Google Sheets webhook sync
├── docker-compose.yml
└── README.md
```

---

## Connecting Cloud PostgreSQL + Multi-User Server + Google Sheets

### 1. Provision Cloud PostgreSQL
Create a PostgreSQL database on **Neon**, **Supabase**, **Render**, or **Railway** and copy your `DATABASE_URL`.

### 2. Optional: Set Up Automatic Google Sheets Sync
1. Create a Google Sheet for your company expenses.
2. Open **Extensions → Apps Script**, paste the contents of `server/google-apps-script/Code.gs`, and save.
3. *(Recommended)* In **Project Settings → Script Properties**, add `SYNC_SECRET` with a random secret string.
4. Click **Deploy → New deployment → Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
5. Copy the generated Web App URL.

### 3. Deploy & Configure `server/`
Set these environment variables on your Node host (Render / Railway / VPS) or in `server/.env`:
```env
PORT=4000
DATABASE_URL=postgresql://...
PGSSL=true
JWT_SECRET=<long-random-secret>
GOOGLE_SHEETS_WEBHOOK_URL=https://script.google.com/macros/s/.../exec
GOOGLE_SHEETS_SECRET=<same-secret-as-SYNC_SECRET>
CORS_ORIGIN=*
```
Start the API (`npm install && npm start`). `schema.sql` automatically creates the `users`, `expenses`, and `receipt_files` tables. Verify `https://<your-api>/api/health` returns `{"ok":true,"database":"connected","storage":"postgres-receipts","auth":"jwt"}`.

### 4. Connect the Mobile App / APK
1. Open **PULSE Expense Tracker** → **Settings** → **Storage Mode** → select **Multi-User Server**.
2. Enter `https://<your-api>/api` under **Express API Endpoint** and tap **Save & Reconnect**.
3. Sign in or create an account (the first user registered on a fresh database becomes **Admin**; later signups start as **Employee**).

---

## Verification & Build Commands

**Server tests:**
```bash
cd server
npm install
npm test
```

**Mobile checks:**
```bash
cd mobile
npm install
npm run typecheck
npm test
npx expo-doctor
```

**Rebuild Android APK via EAS:**
```bash
cd mobile
npx eas build --platform android --profile preview
```
