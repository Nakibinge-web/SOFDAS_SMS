# Cross-Platform School Management System (SMS)

A cross-platform **School Management System** with **Web**, **Desktop**, and **Mobile** frontends powered by a single centralized **Laravel REST API** and **MySQL** database.

## Table of Contents

- [1. Project Structure & Ports](#1-project-structure--ports)
- [2. Prerequisites](#2-prerequisites)
- [3. Clone the Repository](#3-clone-the-repository)
- [4. Backend Setup (`backend/`)](#4-backend-setup-backend)
- [5. Running the Frontends](#5-running-the-frontends)
  - [Web App (`web/`)](#a-web-app-web)
  - [Desktop App (`desktop/`)](#b-desktop-app-desktop)
  - [Mobile App (`mobile/`)](#c-mobile-app-mobile)
- [6. Database Schema & Seeded Accounts](#6-database-schema--seeded-accounts)
- [7. Tech Stack](#7-tech-stack)
- [8. API Documentation](#8-api-documentation)
- [9. Running Tests & Type Checks](#9-running-tests--type-checks)
- [10. Building for Production](#10-building-for-production)
- [11. Collaborator Notes & Troubleshooting](#11-collaborator-notes--troubleshooting)

---

## 1. Project Structure & Ports

```text
MyProject/
├── backend/       # Laravel 13 REST API (/api/v1/*) + MySQL + Sanctum auth
├── web/           # React + Vite + TypeScript + Tailwind CSS web dashboard
├── desktop/       # Electron + React + Vite + TypeScript desktop app (reuses web/src)
├── mobile/        # React Native + Expo Router + TypeScript mobile app (Android/iOS)
├── .gitignore
└── README.md
```

| Folder | Role | Local Dev Command | Default URL / Port |
|---|---|---|---|
| `backend/` | Centralized REST API (**start first**) | `php artisan serve --host=0.0.0.0 --port=8000` | `http://localhost:8000/api/v1` |
| `web/` | Browser web dashboard | `npm run dev` | `http://localhost:5173` |
| `desktop/` | Electron desktop app | `npm run dev` | Renderer `http://localhost:5174` + Electron window |
| `mobile/` | Expo React Native app | `npm start` or `npm run android` | Metro bundler `:8081` (Emulator / Expo Go) |

> **Important:** Always keep the `backend/`, `web/`, `desktop/`, and `mobile/` folders together in the repository root. The `desktop/` app imports shared UI and API modules directly from `../web/src` via the `@web` Vite alias.

---

## 2. Prerequisites

Install the following tools before setting up the project:

- **Git**
- **PHP `>= 8.3`** (verified on `8.5.12`) with extensions: `bcmath`, `pdo_mysql`, `pdo_sqlite`, `mbstring`, `openssl`, `fileinfo`, `zip`
- **Composer `2.x`**
- **MySQL 8+ or MariaDB** (e.g., via **XAMPP**, Laragon, Docker, or a local MySQL installation)
- **Node.js `>= 24.0.0`** and **npm `>= 11`** (required by `web/` and `desktop/`)
- **For Mobile (`mobile/`) only:** Android Studio (with an Android Emulator) **or** the **Expo Go** app on a physical Android/iOS device

Verify your local toolchain:

```bash
php -v
composer -V
node -v
npm -v
```

---

## 3. Clone the Repository

```bash
git clone <your-github-repo-url>
cd MyProject
```

*(Replace `<your-github-repo-url>` and `MyProject` with your repository URL and cloned folder name.)*

---

## 4. Backend Setup (`backend/`)

All three frontends (`web`, `desktop`, `mobile`) connect to the Laravel API in `backend/`. Set up and start the backend **first**.

### Step 1: Install PHP Dependencies

```bash
cd backend
composer install
```

### Step 2: Create and Configure `.env`

Copy the environment template and generate the Laravel application key:

```bash
# macOS / Linux / Git Bash / PowerShell
cp .env.example .env

# Windows Command Prompt (CMD)
copy .env.example .env
```

Generate the app key:

```bash
php artisan key:generate
```

Open `backend/.env` and verify your local MySQL credentials:

```env
APP_URL=http://localhost:8000
FRONTEND_URL=http://localhost:5173

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=school_management_system
DB_USERNAME=root
DB_PASSWORD=

CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:8081,null
```

### Step 3: Create the MySQL Database

Start your MySQL service (for example, start **MySQL** in the XAMPP Control Panel), then create the database using phpMyAdmin or the MySQL CLI:

```sql
CREATE DATABASE school_management_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### Step 4: Run Migrations, Seed Data, and Link Storage

```bash
php artisan migrate --seed
php artisan storage:link
```

*(To reset and re-seed the database from scratch at any time, run `php artisan migrate:fresh --seed`.)*

### Step 5: Start the Backend Server

Bind to `0.0.0.0` so localhost clients (`web`, `desktop`), Android emulators (`10.0.2.2`), and physical phones on your Wi-Fi network can all reach the API:

```bash
php artisan serve --host=0.0.0.0 --port=8000
```

Verify the API is running by visiting:
- `http://localhost:8000/api/v1/health`

Leave this terminal running while developing the frontends.

---

## 5. Running the Frontends

Open a **new terminal** for each frontend you want to run.

### A. Web App (`web/`)

1. Install dependencies and copy `.env`:

   ```bash
   cd web
   npm install
   cp .env.example .env
   ```

2. Confirm `web/.env` points to your running Laravel backend:

   ```env
   VITE_API_URL=http://localhost:8000/api/v1
   VITE_APP_NAME="School Management System"
   ```

3. Start the Vite development server:

   ```bash
   npm run dev
   ```

4. Open **`http://localhost:5173`** on your PC (or **`http://<YOUR_PC_IP>:5173`** from another device on the same network — the app automatically resolves `localhost` in `VITE_API_URL` to the PC's address).

Other useful `web/` scripts:
- `npm run build` — Type-check and create production bundle in `web/dist/`
- `npm run preview` — Preview production build locally on `http://localhost:4173`
- `npm run typecheck` — Run TypeScript check (`tsc --noEmit`)

---

### B. Desktop App (`desktop/`)

The Electron desktop app packages a Vite-built React renderer that shares modules from `web/src` and stores auth tokens securely via Electron's OS-encrypted `safeStorage`.

> **Tip:** Make sure you have already run `npm install` inside `web/` if you plan to edit shared files in `web/src`.

1. Install dependencies and copy `.env`:

   ```bash
   cd desktop
   npm install
   cp .env.example .env
   ```

2. Confirm `desktop/.env`:

   ```env
   VITE_API_URL=http://localhost:8000/api/v1
   VITE_APP_NAME="School Management System"
   ```

3. Start the desktop app in development mode:

   ```bash
   npm run dev
   ```

   This automatically:
   - Starts the Vite renderer dev server on `http://localhost:5174`
   - Compiles `electron/main.ts` and `electron/preload.ts` into `dist-electron/`
   - Launches the Electron desktop window

Other useful `desktop/` scripts:
- `npm run build` — Type-check and compile both renderer and Electron main/preload bundles
- `npm run typecheck` — Run TypeScript check
- `npm run pack:dir` — Build an unpacked desktop app directory for local testing

---

### C. Mobile App (`mobile/`)

Built with React Native, Expo Router, and `expo-secure-store`.

1. Install dependencies and copy `.env`:

   ```bash
   cd mobile
   npm install
   cp .env.example .env
   ```

2. Confirm `mobile/.env` uses the portable `localhost` API URL (no hardcoded LAN IP needed):

   ```env
   EXPO_PUBLIC_API_URL=http://localhost:8000/api/v1
   EXPO_PUBLIC_APP_NAME="School Management System"
   ```

   In development mode, the mobile API client automatically resolves `localhost` to the right host for whoever is running it:
   - **Physical Phone (Expo Go on same Wi-Fi):** automatically adopts your PC's live LAN IP from Expo Metro
   - **Android Emulator:** automatically maps `localhost` to `10.0.2.2`
   - **iOS Simulator / Web:** uses `localhost` (or the host PC's address when opened over LAN)

   > Make sure the backend is started with `php artisan serve --host=0.0.0.0 --port=8000` and that port `8000` is allowed through your computer's firewall.

3. Start the mobile app:

   ```bash
   # Interactive Expo CLI (scan the QR code with Expo Go, or press 'a' for Android / 'i' for iOS)
   npm start

   # Launch directly on a running Android Emulator / USB device
   npm run android

   # Launch on iOS Simulator (macOS only)
   npm run ios

   # Preview mobile screens in a web browser
   npm run web
   ```

---

## 6. Database Schema & Seeded Accounts

### Core Database Tables (17 Application Tables + Default Laravel Tables)

The `backend/database/migrations/` folder defines the core 17-table school schema alongside Laravel's standard framework tables (`password_reset_tokens`, `sessions`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`, `personal_access_tokens`):

| # | Table | Key Relationships & Purpose |
|---|---|---|
| 1 | `users` | Login accounts (extended with `phone`, `avatar_path`, `status`, `last_login_at`, soft deletes) |
| 2 | `students` | Student profiles (`streams` **1 → N** `students` via `stream_id`; optional 1:1 `user_id`) |
| 3 | `teachers` | Teacher profiles (1:1 `user_id` → `users`) |
| 4 | `subjects` | Academic subjects catalog (`code`, `department`, `is_compulsory`, `pass_mark`) |
| 5 | `classes` | School classes (`classes` **1 → N** `streams`) |
| 6 | `streams` | Class streams (`class_id` → `classes`; **1 → N** `students`) |
| 7 | `admissions` | Admission applications & enrollment tracking (`class_id`, `stream_id`, `student_id`, `processed_by`) |
| 8 | `fees` | Student fee records (**1 ↔ 1** with `students` via unique `student_id`, updated by Bursar/Admin) |
| 9 | `attendance` | Daily/session attendance (**1 → N** from `users` via `user_id`, plus optional `stream_id`, `subject_id`, `recorded_by`) |
| 10 | `roles` | System roles (`super_admin`, `school_admin`, `bursar`, `teacher`, `student`) & custom roles (`is_system = false`, e.g., `class_teacher`) |
| 11 | `permissions` | Granular module permissions (`module`, `name`, `display_name`) |
| 12 | `user_role` | Many-to-many pivot (`users` ↔ `roles`) with `assigned_by` and `assigned_at` |
| 13 | `student_subject` | Many-to-many pivot (`students` ↔ `subjects`) |
| 14 | `teacher_subject` | Many-to-many pivot (`teachers` ↔ `subjects`) |
| 15 | `teacher_stream` | Many-to-many pivot (`teachers` ↔ `streams`) including `is_class_teacher` |
| 16 | `role_permission` | Many-to-many pivot (`roles` ↔ `permissions`) |
| 17 | `staff` | Staff profiles linked 1:1 to `users`, classified by `staff_category` (`teaching` or `non_teaching`) |

> **Collaborator Note on Schema Alignment:** The database migrations and seeders in `backend/database/` have been streamlined to the 17 core tables above. Existing controllers, API routes, middleware, form requests, and resources in `backend/app/` and `backend/routes/` have been preserved intentionally so the team can align models and endpoints incrementally without losing prior scaffolding.

### Seeded Demo Accounts (Development Only)

Running `php artisan migrate --seed` populates `RolePermissionSeeder` and `DemoDataSeeder`. All seeded accounts use password: **`Password@123`**

| Role(s) | Email | Notes |
|---|---|---|
| `super_admin` | `superadmin@sms.local` | Full system access including role/permission management |
| `school_admin` | `admin@sms.local` | Daily school administration, admissions, classes, streams |
| `bursar` | `bursar@sms.local` | Student fees, fee collection, receipts, financial reports |
| `teacher`, `class_teacher` | `teacher@sms.local` | Teacher assigned both the system `teacher` role and custom `class_teacher` role |
| `teacher` | `teacher2@sms.local` | Subject teacher account |
| `student` | `student@sms.local` | Enrolled in Senior 1 – East (`SMS-2026-0001`) |
| `student` | `faith.mukasa@sms.local` | Enrolled in Senior 3 – East (`SMS-2026-0002`) |
| `student` | `brian.okello@sms.local` | Enrolled in Senior 1 – West (`SMS-2026-0003`) |

---

## 7. Tech Stack

| Layer | Technologies |
|---|---|
| **Backend (`backend/`)** | PHP 8.3+, Laravel 13, Laravel Sanctum 4, MySQL 8+ / MariaDB, PHPUnit 12 |
| **Web (`web/`)** | React 19, Vite 8, TypeScript 5.9, React Router 7, Axios, Tailwind CSS 4, Vitest |
| **Desktop (`desktop/`)** | Electron 45, electron-builder 26, React 19, Vite 8, TypeScript 5.9, Vitest |
| **Mobile (`mobile/`)** | Expo SDK 58, Expo Router, React Native 0.88, `expo-secure-store`, Axios, TypeScript |

---

## 8. API Documentation

- OpenAPI 3.1 specification: `backend/docs/openapi.yaml`
- Base prefix: `/api/v1`
- Authentication: Laravel Sanctum Bearer Token (`Authorization: Bearer <token>`)
- Standard JSON response envelope:

```json
{
  "success": true,
  "message": "Request successful.",
  "data": {},
  "meta": {
    "current_page": 1,
    "last_page": 1,
    "per_page": 15,
    "total": 0
  }
}
```

---

## 9. Running Tests & Type Checks

### Backend (PHPUnit)

```bash
cd backend
php artisan test
```

### Web (Vitest + TypeScript)

```bash
cd web
npm run typecheck
npm run test
```

### Desktop (Vitest + TypeScript)

```bash
cd desktop
npm run typecheck
npm run test
```

### Mobile (TypeScript & Android Bundle Export)

```bash
cd mobile
npm run typecheck
npm run export:android
```

---

## 10. Building for Production

Production environment templates are provided in every folder:
- `backend/.env.production.example`
- `web/.env.production.example`
- `desktop/.env.production.example`
- `mobile/.env.production.example`

### Backend

```bash
cd backend
composer install --no-dev --optimize-autoloader
php artisan migrate --force
php artisan db:seed --class=RolePermissionSeeder --force
php artisan config:cache
php artisan route:cache
php artisan view:cache
php artisan storage:link
```

### Web

```bash
cd web
# Update VITE_API_URL to your production HTTPS API URL first
npm run build
```

Deploy `web/dist/` to any static host (Nginx, Vercel, Netlify, Cloudflare Pages) with SPA fallback to `index.html`.

### Desktop Installers

```bash
cd desktop
# Update VITE_API_URL to your production HTTPS API URL first
npm run package:win     # Windows installer & portable .exe in desktop/release/
npm run package:mac     # macOS .dmg / .zip (run on macOS)
npm run package:linux   # Linux AppImage / .deb
```

### Mobile Builds (Expo EAS)

```bash
cd mobile
# Configure EXPO_PUBLIC_API_URL in eas.json or EAS Secrets
npx eas build --platform android --profile preview      # Internal APK
npx eas build --platform android --profile production   # Google Play AAB
```

---

## 11. Collaborator Notes & Troubleshooting

- **Never commit `.env` files or build artifacts:** `.gitignore` already excludes `.env`, `vendor/`, `node_modules/`, `dist/`, `dist-electron/`, `release/`, and `.expo/`. Always share new environment keys via the `.env.example` files.
- **Database connection refused (`SQLSTATE[HY000] [2002]`):** Make sure MySQL is running (e.g., via XAMPP) and `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, and `DB_PASSWORD` in `backend/.env` match your local setup.
- **`No application encryption key has been specified`:** Run `php artisan key:generate` inside `backend/`.
- **Changes to `backend/.env` not taking effect:** Run `php artisan config:clear` and restart `php artisan serve`.
- **CORS errors in browser/desktop:** Verify your frontend origin (e.g., `http://localhost:5173` or `http://localhost:5174`) is listed in `CORS_ALLOWED_ORIGINS` inside `backend/.env`, then run `php artisan config:clear`.
- **Mobile app cannot reach backend API:**
  - On an Android Emulator, `localhost` refers to the emulator itself—use `http://10.0.2.2:8000/api/v1`.
  - On a physical device, ensure both the phone and computer are on the same Wi-Fi network, use your computer's LAN IP in `mobile/.env`, and start Laravel with `--host=0.0.0.0`.
- **Missing PHP extensions on `composer install`:** Enable `bcmath`, `pdo_mysql`, `fileinfo`, `mbstring`, `openssl`, and `zip` in your `php.ini` file and restart your terminal.
