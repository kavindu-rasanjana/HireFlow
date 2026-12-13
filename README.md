# HireFlow — Job Application Tracking SaaS

A full-stack **Job Application Management & Career Pipeline SaaS** built with **Next.js App Router**, **TypeScript**, **Tailwind CSS**, **Supabase Authentication**, **Supabase PostgreSQL (with Row Level Security & SQL Triggers)**, **Recharts**, and **dnd-kit**.

> Built as a production-style SaaS portfolio project featuring cookie-based SSR authentication, real-time analytics, drag-and-drop Kanban stage management, and an immutable database-triggered audit timeline for every status transition.

**Repository:** [https://github.com/sampleritgithubl/HireFlow](https://github.com/sampleritgithubl/HireFlow)

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Key Features](#key-features)
3. [Screenshots](#screenshots)
4. [Technology Stack](#technology-stack)
5. [Project Architecture & Folder Structure](#project-architecture--folder-structure)
6. [Installation and Local Setup](#installation-and-local-setup)
7. [Environment Variables](#environment-variables)
8. [Supabase Database Setup](#supabase-database-setup)
9. [Running the Development Server](#running-the-development-server)
10. [Production Build](#production-build)
11. [Deployment Guide (Vercel)](#deployment-guide-vercel)
12. [Security Features](#security-features)
13. [Future Improvements](#future-improvements)
14. [Author & Links](#author--links)

---

## Project Overview

Job seekers often lose track of roles across spreadsheets, bookmarks, and email threads. **HireFlow** centralizes the entire job search workflow into a dark-mode SaaS workspace where authenticated users can:

- Track applications across five structured stages (`Applied`, `Screening`, `Interview`, `Offer`, `Rejected`)
- Monitor pipeline statistics, conversion rates, and monthly activity on an interactive dashboard
- Manage applications via a searchable/filterable table or a drag-and-drop Kanban board
- Inspect an immutable, chronological status history timeline recorded automatically at the PostgreSQL layer

All application data and status history records are isolated per authenticated user via Supabase Auth and PostgreSQL Row Level Security (RLS).

---

## Key Features

### Authentication
- Email and password **Sign Up**, **Login**, **Logout**, **Forgot Password**, **Update Password**, and **OTP Email Confirmation** routes powered by `@supabase/ssr`.
- Cookie-based server session handling across Server Components, Server Actions, Route Handlers, and Next.js `proxy.ts`.
- Automatic redirection of unauthenticated requests on protected routes to `/auth/login`.

### Job Application Management (CRUD)
- Full **Create**, **Read**, **Update**, and **Delete** workflows on `/applications` backed by validated Next.js Server Actions (`lib/applications/actions.ts`).
- Supports `company_name`, `job_title`, `location`, `job_url`, `salary`, `status`, `applied_date`, and `notes`.
- Client- and server-side validation, loading states, inline error feedback, and a confirmation dialog before deletion.
- Real-time search by company name or job title, filtering by status, and sorting by application date (`Newest` / `Oldest`).

### Application Status Tracking
- Standardized five-stage pipeline: `Applied`, `Screening`, `Interview`, `Offer`, and `Rejected`.
- Quick inline status dropdown on `/applications`, full edit modal support, and drag-and-drop transitions on `/kanban`.

### Status History Timeline
- Clicking **View Details** on any application opens a details modal (`ApplicationDetailsModal`) displaying all role details alongside a vertical chronological **Status History** timeline (`changed_at` ascending).
- Every real transition (`old_status → new_status`) is automatically captured in `public.application_status_history` by the PostgreSQL trigger `trg_applications_status_history`.
- Editing non-status fields (such as `notes` or `salary`) or re-saving the same status does not create duplicate history entries (`WHEN (OLD.status IS DISTINCT FROM NEW.status)`).
- Displays a clean empty state when no status changes have occurred yet.

### Drag-and-Drop Kanban Board
- Dedicated `/kanban` workspace built with `@dnd-kit/core` and `@dnd-kit/sortable`.
- Displays all five pipeline columns with live card counts and empty-column drop states.
- Reuses `updateApplicationStatusAction` on cross-column drops so status changes persist to Supabase and trigger Status History automatically.
- Includes in-flight saving locks to prevent duplicate writes and automatic rollback to the card's original column if a server update fails.

### Advanced Dashboard
- Dedicated `/dashboard` overview featuring a collapsible dark SaaS sidebar, local SVG atmospheric background (`public/images/hireflow-background.svg`), and career-journey hero illustration (`public/images/dashboard-hero.svg`).
- Functional date range selector (`All Time`, `Last 30 Days`, `Last 90 Days`, `This Year`) filtering KPI cards, analytics charts, and recent applications.
- Six live KPI cards (`Total Applications`, `Applied`, `Screening`, `Interview`, `Offers`, `Rejected`), Quick Actions, **Recent Applications** (latest 5), **Upcoming Interviews** empty state, and supporting `/analytics`, `/profile`, and `/settings` workspace routes.

### Analytics and Charts
- Built with **Recharts** on `/dashboard` and `/analytics`:
  - **Status Distribution** donut chart with live counts per stage
  - **Monthly Application Activity** bar chart grouped by `applied_date`
  - **Pipeline Progression**, **Interview Conversion**, and **Offer Rate** metrics calculated strictly from actual user records, with graceful empty states when no data exists.

### Recent Activity
- Displays recent status transitions (`company_name`, `old_status → new_status`, and timestamp) queried directly from `public.application_status_history` in parallel with `public.applications` (zero N+1 queries).

### Responsive UI
- Fully responsive layouts across desktop, tablet, and mobile: collapsible desktop sidebar, slide-out mobile navigation drawer, desktop data table paired with mobile cards on `/applications`, responsive Kanban grid, and adaptive modals.

---

## Screenshots

> Add screenshots of your local or deployed application inside a `docs/screenshots/` folder and update the paths below.

| View | Preview |
|---|---|
| **Dashboard** | `![HireFlow Dashboard](docs/screenshots/dashboard.png)` *(Placeholder)* |
| **Applications** | `![HireFlow Applications](docs/screenshots/applications.png)` *(Placeholder)* |
| **Kanban Board** | `![HireFlow Kanban Board](docs/screenshots/kanban.png)` *(Placeholder)* |
| **Analytics** | `![HireFlow Analytics](docs/screenshots/analytics.png)` *(Placeholder)* |

---

## Technology Stack

| Category | Technology |
|---|---|
| **Framework** | Next.js `16.5.1` (App Router, Turbopack, Cache Components, `proxy.ts`) |
| **Language** | TypeScript (`^5`, `strict: true`) |
| **UI Library** | React (`^19.0.0`) |
| **Styling** | Tailwind CSS (`^3.4.1`), `tailwindcss-animate`, `clsx`, `tailwind-merge`, `class-variance-authority` |
| **UI Primitives & Icons** | shadcn/ui (`new-york` style), Radix UI (`checkbox`, `dropdown-menu`, `label`, `slot`), Lucide React (`^0.511.0`), `next-themes` |
| **Charts & Data Viz** | Recharts (`^3.11.3`) |
| **Drag and Drop** | `@dnd-kit/core` (`^6.3.1`), `@dnd-kit/sortable` (`^10.0.0`), `@dnd-kit/utilities` (`^3.2.2`) |
| **Backend & Auth** | Supabase Authentication & PostgreSQL (`@supabase/ssr`, `@supabase/supabase-js`) |
| **Linting** | ESLint (`^9`) with `eslint-config-next` |

---

## Project Architecture & Folder Structure

```text
hireflow/
├── app/
│   ├── analytics/page.tsx           # Dedicated pipeline analytics & transition log page
│   ├── applications/page.tsx        # Applications CRUD, search, filter & sort page
│   ├── auth/
│   │   ├── confirm/route.ts         # Email OTP verification handler
│   │   ├── error/page.tsx           # Auth error page
│   │   ├── forgot-password/page.tsx # Password reset request page
│   │   ├── login/page.tsx           # Sign-in page
│   │   ├── sign-up/page.tsx         # Registration page
│   │   ├── sign-up-success/page.tsx # Post-signup confirmation notice
│   │   └── update-password/page.tsx # Password update page
│   ├── dashboard/page.tsx           # Main HireFlow dashboard route
│   ├── kanban/page.tsx              # Drag-and-drop Kanban board route
│   ├── profile/page.tsx             # Authenticated user profile & summary page
│   ├── protected/                   # Starter protected route example
│   ├── settings/page.tsx            # Account security & password settings route
│   ├── globals.css                  # Tailwind directives & theme CSS variables
│   ├── layout.tsx                   # Root layout with Geist font & ThemeProvider
│   └── page.tsx                     # Public landing page
├── components/
│   ├── hireflow/
│   │   ├── app-shell.tsx            # Collapsible sidebar, mobile drawer & full-page background
│   │   ├── application-analytics.tsx# Recharts donut/bar charts & conversion metrics
│   │   ├── application-details-modal.tsx # Application details & Status History timeline
│   │   ├── application-form-modal.tsx    # Add/Edit application modal with validation
│   │   ├── applications-manager.tsx # Searchable, filterable applications table & cards
│   │   ├── dashboard-view.tsx       # Hero, quick actions, KPIs, recent apps & activity
│   │   ├── delete-application-dialog.tsx # Delete confirmation modal
│   │   ├── kanban-board.tsx         # dnd-kit 5-column Kanban board with rollback
│   │   ├── status-badge.tsx         # Color-coded pipeline status badges
│   │   └── workspace-skeleton.tsx   # Suspense loading skeleton
│   ├── ui/                          # shadcn/ui primitives (badge, button, card, etc.)
│   ├── auth-button.tsx              # Server navbar auth state button
│   ├── login-form.tsx               # Client login form
│   ├── sign-up-form.tsx             # Client sign-up form
│   ├── forgot-password-form.tsx     # Client forgot-password form
│   ├── update-password-form.tsx     # Client update-password form
│   └── logout-button.tsx            # Client sign-out button
├── lib/
│   ├── applications/
│   │   ├── actions.ts               # Server Actions (CRUD, status update, history query)
│   │   ├── queries.ts               # Server-side Supabase data fetching
│   │   └── types.ts                 # Shared TypeScript interfaces, validation & stats helpers
│   ├── supabase/
│   │   ├── client.ts                # Browser Supabase client
│   │   ├── proxy.ts                 # Session refresh & unauthenticated route redirect
│   │   └── server.ts                # Server Component / Server Action Supabase client
│   └── utils.ts                     # cn() utility & env variable check
├── public/
│   └── images/
│       ├── dashboard-hero.svg       # Local SVG skyline illustration for dashboard hero
│       └── hireflow-background.svg  # Local full-viewport AI-inspired background SVG
├── proxy.ts                         # Next.js 16 request proxy entrypoint
├── .env.example                     # Environment variable template (placeholders only)
├── next.config.ts                   # Next.js configuration (cacheComponents enabled)
├── tailwind.config.ts               # Tailwind CSS theme configuration
└── package.json                     # Dependencies and npm scripts
```

---

## Installation and Local Setup

### Prerequisites
- **Node.js** 20+ and **npm**
- A **Supabase** project ([supabase.com](https://supabase.com))

### 1. Clone the repository

```bash
git clone https://github.com/sampleritgithubl/HireFlow.git
cd HireFlow
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Fill in your Supabase values inside `.env.local` (see [Environment Variables](#environment-variables)), then run the database SQL setup in [Supabase Database Setup](#supabase-database-setup).

---

## Environment Variables

HireFlow reads the following public environment variables (matching `.env.example`):

```env
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key
```

- Find both values in **Supabase Dashboard → Project Settings → API / API Keys**.
- Never commit `.env.local` to version control (it is excluded by `.gitignore`).
- Never use or expose a `service_role` or secret key in client or frontend code.

---

## Supabase Database Setup

Run the following SQL in your **Supabase Dashboard → SQL Editor** to configure the `public.applications` table, `public.application_status_history` audit table, Row Level Security policies, and the automatic status history trigger.

### 1. `public.applications` Table & RLS

```sql
CREATE TABLE IF NOT EXISTS public.applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name text NOT NULL,
  job_title text NOT NULL,
  location text,
  job_url text,
  salary text,
  status text NOT NULL DEFAULT 'Applied'
    CHECK (status IN ('Applied', 'Screening', 'Interview', 'Offer', 'Rejected')),
  applied_date date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_applications_user_applied_date
  ON public.applications (user_id, applied_date DESC);

ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own applications"
  ON public.applications FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own applications"
  ON public.applications FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own applications"
  ON public.applications FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own applications"
  ON public.applications FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
```

### 2. `public.application_status_history` Table, RLS & Trigger

```sql
CREATE TABLE IF NOT EXISTS public.application_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  old_status text NOT NULL,
  new_status text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_application_status_history_app_changed
  ON public.application_status_history (application_id, changed_at ASC);

CREATE INDEX IF NOT EXISTS idx_application_status_history_user_id
  ON public.application_status_history (user_id);

ALTER TABLE public.application_status_history ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.application_status_history FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.application_status_history TO authenticated;

CREATE POLICY "Users can view their own application status history"
  ON public.application_status_history
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.log_application_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.application_status_history (
      application_id,
      user_id,
      old_status,
      new_status,
      changed_at
    )
    VALUES (
      NEW.id,
      NEW.user_id,
      OLD.status::text,
      NEW.status::text,
      pg_catalog.now()
    );
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.log_application_status_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_applications_status_history ON public.applications;

CREATE TRIGGER trg_applications_status_history
  AFTER UPDATE OF status ON public.applications
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.log_application_status_change();
```

### 3. Supabase Auth URL Configuration
In **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL:** `http://localhost:3000` (update to your production URL when deployed)
- **Redirect URLs:** `http://localhost:3000/**` (plus your production domain wildcard)

---

## Running the Development Server

Start the local Next.js development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. Press `Ctrl + C` in the terminal to stop the server.

Available workspace routes (when signed in):
- `/dashboard` — Main SaaS overview, KPIs, analytics, recent applications & activity
- `/applications` — Full CRUD table, search, filter, sort & status history modal
- `/kanban` — Drag-and-drop pipeline board
- `/analytics` — Dedicated charts, conversion metrics & pipeline transitions
- `/profile` — Account summary and Supabase user metadata
- `/settings` — Security and password update links

---

## Production Build

Run type checking, linting, and the production build before deploying:

```bash
npx tsc --noEmit
npx eslint app components lib
npm run build
```

To run the compiled production server locally:

```bash
npm run start
```

---

## Deployment Guide (Vercel)

1. Push your repository to GitHub (excluding `.env.local`).
2. Import **sampleritgithubl/HireFlow** in [Vercel](https://vercel.com/new).
3. Add the required Environment Variables in Vercel project settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
4. Deploy the project.
5. In **Supabase Dashboard → Authentication → URL Configuration**, update **Site URL** to your Vercel domain (e.g., `https://your-hireflow-app.vercel.app`) and add `https://your-hireflow-app.vercel.app/**` to **Redirect URLs**.

---

## Security Features

- **Row Level Security (RLS):** Enabled on both `public.applications` and `public.application_status_history`, restricting all reads and writes to `auth.uid() = user_id`.
- **Immutable Audit History:** `authenticated` and `anon` roles have no `INSERT`, `UPDATE`, or `DELETE` grants or policies on `public.application_status_history`. Only the `SECURITY DEFINER` trigger `log_application_status_change()` (with `search_path = pg_catalog, public` and execution revoked from `PUBLIC`, `anon`, and `authenticated`) inserts history rows.
- **Server-Side Identity Enforcement:** Server queries (`lib/applications/queries.ts`) and Server Actions (`lib/applications/actions.ts`) verify the session via `supabase.auth.getUser()`, ignore client-supplied `user_id` values, and scope queries/mutations with `.eq("user_id", user.id)`.
- **Request Proxy Protection:** `proxy.ts` (`lib/supabase/proxy.ts`) refreshes Supabase auth cookies on requests and redirects unauthenticated traffic away from private routes to `/auth/login`.
- **No Secret Leakage:** Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are used; `service_role` keys are never exposed in the codebase.

---

## Future Improvements

- Interview date/time scheduling fields and calendar reminders (to power live scheduled events in **Upcoming Interviews**)
- Resume / cover letter attachment storage via Supabase Storage
- CSV export for job application records
- Email or reminder notifications for follow-up dates
- Automated end-to-end Playwright test suite covering authenticated CRUD, Kanban transitions, and cross-user RLS verification

---

## Author & Links

- **Author:** Kavindu Rasanjana
- **GitHub Profile:** [@sampleritgithubl](https://github.com/sampleritgithubl)
- **Project Repository:** [https://github.com/sampleritgithubl/HireFlow](https://github.com/sampleritgithubl/HireFlow)
