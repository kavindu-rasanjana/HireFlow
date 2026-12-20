# HireFlow – Smart Job Application Management Platform

**A centralized career management platform designed to simplify job discovery, application tracking, and follow-up management.**

HireFlow is a full-stack web application that helps job seekers organize their job search process in one place. It provides tools to discover job opportunities, manage applications, track application progress, organize saved jobs, and stay on top of important follow-ups.

The platform combines job management, analytics, reminders, and Gmail integration to create a more structured and efficient job-search experience.

**Live Demo:** https://hire-flow-gamma-swart.vercel.app  
**Source Code:** https://github.com/sampleritgithubl/HireFlow

---

## Overview

Managing multiple job applications across different platforms can become difficult. Applicants often lose track of application statuses, forget follow-ups, and struggle to maintain an organized record of their job search.

HireFlow addresses these challenges through a centralized dashboard where users can manage their job-search activities efficiently.

## Key Features

### 1. Dashboard
- Centralized overview of job-search activities.
- Application statistics and progress summaries.
- Quick access to important sections.
- Visual insights into application activity.

### 2. Job Discovery
- Browse available job opportunities from integrated job sources.
- Explore job listings in one centralized interface.
- Review job details and access original job application links.
- Save interesting opportunities for later.

### 3. Application Management
- Create and manage job application records.
- Store company names, job titles, locations, salary details, and job URLs.
- Track application dates and current statuses.
- Add notes and maintain application-related information.
- Prevent duplicate application records.

### 4. Kanban Application Tracking
- Manage applications through a visual Kanban board.
- Organize applications by their current status.
- Move applications between workflow stages.
- Maintain a clear overview of application progress.

### 5. Saved Jobs
- Save interesting job opportunities.
- Access saved listings from a dedicated section.
- Manage job opportunities before applying.

### 6. Reminders and Follow-ups
- Create reminders for important job-search activities.
- Organize upcoming follow-ups.
- Track application-related deadlines and tasks.

### 7. Analytics
- Visualize job application statistics.
- Monitor application progress.
- Understand job-search activity through charts and summaries.

### 8. Gmail Integration
- Connect a Gmail account using Google OAuth.
- Synchronize relevant sent-email information.
- Associate email activity with job applications.
- Support email reply tracking.

### 9. Authentication and Account Management
- Secure user authentication using Supabase Auth.
- Protected application routes.
- User profile and account settings.
- Password recovery and update functionality.

---

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Styling | Tailwind CSS, shadcn/ui |
| Backend | Next.js API Routes |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| Email Integration | Gmail API, Google OAuth 2.0 |
| Data Visualization | Recharts |
| Version Control | Git, GitHub |
| Deployment | Vercel |

---

## Application Architecture

HireFlow uses a modern full-stack architecture.

```text
                    User
                     |
                     v
              Next.js Application
                     |
          +----------+----------+
          |                     |
          v                     v
    Authentication         Application UI
          |                     |
          v                     v
      Supabase Auth       Next.js API Routes
                                |
                 +--------------+--------------+
                 |              |              |
                 v              v              v
             Supabase       Gmail API      Job Sources
             Database       Integration    Integration
                 |
                 v
          Application Data
```

---

## Main Application Modules

```text
HireFlow
│
├── Dashboard
│
├── Job Discovery
│   ├── Browse Jobs
│   └── Job Details
│
├── Saved Jobs
│
├── Applications
│   ├── Application Records
│   └── Status History
│
├── Kanban Board
│
├── Reminders
│
├── Analytics
│
├── Gmail Integration
│
└── Account
    ├── Profile
    └── Settings
```

---

## Getting Started

Follow these steps to run HireFlow locally.

### Prerequisites

- Node.js (LTS version recommended)
- npm
- Git
- Supabase account
- Google Cloud project (for Gmail integration)

### 1. Clone the Repository

```bash
git clone https://github.com/sampleritgithubl/HireFlow.git

cd HireFlow
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env.local` file in the project root.

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key

SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret

GMAIL_REDIRECT_URI=http://localhost:3000/api/gmail/callback
GMAIL_TOKEN_ENCRYPTION_KEY=your_existing_encryption_key
```

**Important:**
- Never commit `.env.local` to GitHub.
- Keep service-role keys and Google OAuth secrets private.
- Use the same Gmail token encryption key when accessing existing encrypted Gmail tokens.
- Configure the appropriate redirect URI in Google Cloud Console.

### 4. Configure Supabase

1. Create a Supabase project.
2. Configure the project URL and API keys.
3. Apply the database migration files included in the repository.
4. Configure Authentication URL settings and redirect URLs.
5. Enable the required authentication providers.

### 5. Configure Gmail Integration

1. Create or select a Google Cloud project.
2. Enable the Gmail API.
3. Configure the Google OAuth consent screen.
4. Create OAuth 2.0 credentials.
5. Add the required callback URL to the authorized redirect URIs.
6. Configure the Gmail environment variables.

### 6. Run the Development Server

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

---

## Production Deployment

HireFlow is deployed using Vercel.

**Live Application:** https://hire-flow-gamma-swart.vercel.app

For production deployment:
1. Push the project to GitHub.
2. Import the repository into Vercel.
3. Configure the required environment variables.
4. Configure production redirect URLs in Supabase and Google Cloud.
5. Deploy the application.

---

## Security Considerations

- Authentication is managed through Supabase Auth.
- Protected routes require an authenticated session.
- Database access is controlled through Supabase Row Level Security policies where configured.
- Sensitive environment variables must remain server-side.
- Gmail integration uses Google OAuth authorization.
- Gmail token encryption keys must be kept confidential.

---

## Future Improvements

Potential areas for further development include:

- Additional job-board integrations.
- Advanced job search and filtering.
- Enhanced application analytics.
- Automated follow-up notifications.
- Improved email matching and tracking.
- More personalized job-search insights.

---

## Author

**Kavindu Rasanjana**

BSc in Information Technology – Rajarata University of Sri Lanka

- GitHub: https://github.com/sampleritgithubl
- LinkedIn: https://www.linkedin.com/in/kavindu-rasanjana/
- Portfolio: https://kavindu-rasanjana.me

---

## Project Status

HireFlow is an actively developed full-stack project focused on improving the job application management experience.

**Built with a focus on practical problem-solving, modern web development, and user-centered application design.**
