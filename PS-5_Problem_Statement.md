# DevFusion 4.0: The Developers Hackathon

## Problem Statement 5: Enterprise Project Management & Team Collaboration Platform
**(Jira + Notion + Slack + GitHub)**

| Attribute | Details |
| :--- | :--- |
| **Difficulty** | Advanced |
| **Domain** | SaaS • Productivity • Project Management • DevTools |
| **Duration** | 24–48 Hours |

---

## 📖 Background
Modern software teams use multiple fragmented tools: **Jira** for issue tracking, **Notion** for documentation, **Slack** for communication, **GitHub** for development, **Google Drive** for files, and spreadsheets for reporting. This fragmentation causes context switching, duplicate work, poor visibility, and inefficient collaboration.

This challenge tasks you with building a production-ready **Project Management & Team Collaboration Platform** that combines project planning, task management, documentation, sprint planning, real-time collaboration, issue tracking, analytics, and AI-powered productivity into a single integrated SaaS application. 

Project management platforms remain one of the most common enterprise SaaS products because they require sophisticated role management, workflows, permissions, notifications, and integrations while solving a genuine business need.

---

## 🎯 Objective
Develop a full-stack SaaS application that enables organizations to manage:
- **Projects** & **Teams**
- **Tasks** & **Sprints**
- **Documentation (Wiki)**
- **Meetings** & **Files**
- **Issues** & **Time Tracking**
- **Analytics** & **Team Communication**

---

## 🛠 Mandatory Tech Stack

### Frontend
- **Framework**: Next.js / React
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Layout**: Responsive / Mobile-First Design

### Backend
- **Framework**: Node.js + Express (or Next.js API Routes)

### Database
- **Engine**: PostgreSQL or MongoDB

### Authentication
- **Methods**: Google OAuth, Email Authentication (with JWT / Secure Sessions)

### Storage
- **Provider**: AWS S3 or Cloudinary

### Deployment
- **Platform**: Vercel (Frontend), Railway (Backend)
- **Bonus**: Docker containerization

---

## 🔒 Functional Requirements

### 1. Authentication & Security
- **Sign Up / Login**: Support Google OAuth and Email/Password credentials.
- **Email Verification**: Mandatory verification before a user can create a workspace.
- **Forgot Password**: Support via OTP or Password Reset Email.
- **Session Management**: Secure HTTP-only cookies, refresh token rotation, multiple device login, and "Logout from All Devices" functionality.
- **Two-Factor Authentication (2FA) (Bonus)**: Optional 2FA for Workspace Owners and Admins.

### 2. Multi-Tenant Role-Based Access Control (RBAC)
Support the following roles with specific permissions:
- **Workspace Owner**: Can create workspaces, invite members, assign roles, manage billing/plans, create projects, view analytics, and manage integrations.
- **Project Manager**: Can create projects, create sprints, assign tasks, approve work deliverables, manage milestones, and generate reports.
- **Team Member**: Can view assigned tasks, update task statuses, upload attachments, write comments, log time, and create subtasks.
- **Client**: Restricted project visibility (read-only), view shared wiki documents, comment on tasks, and approve deliverables. Cannot modify project configurations.
- **Platform Admin**: System-wide access to manage all users, organizations, billing, permissions, audit logs, and global settings.

### 3. Public Landing Page
- A marketing page including a **Hero Section**, **Product Features**, **Pricing Plans**, **Testimonials**, **FAQ**, **Contact Form**, **Blog**, **Footer**, **Responsive Navigation**, **Dark Mode**, and **SEO optimization**.

### 4. Workspace & Dashboard Module
- **Workspaces**: Create multiple workspaces, upload custom logos, invite members via email/links, manage departments, and configure tenant permissions.
- **User Dashboard**: Display active projects, pending tasks, upcoming deadlines, sprint progress, team activity feeds, notification inbox, integrated calendar, and productivity scores.

### 5. Project & Task Management
- **Projects**: Project name, description, priority, deadline, member assignment, milestones, files, wiki linkage, and audit/activity timeline.
- **Tasks**: Create tasks containing title, description, assignee, reporter, labels, priority, status, due date, file attachments, checklists, and story points. Support subtasks, task dependencies, recurring tasks, and bulk actions.
- **Kanban Board**: Drag-and-drop task workflow support:
  `Backlog` ➔ `To Do` ➔ `In Progress` ➔ `Code Review` ➔ `Testing` ➔ `Completed`
  *(Users should be able to customize board columns).*

### 6. Sprints & Agile Planning
- **Sprint Management**: Create sprints with name, goal, duration, capacity, and sprint backlog.
- **Metrics**: Display burndown/burnup charts, team velocity tracker, sprint completion rates, and blockers.

### 7. Documentation (Wiki)
- Collaborative documentation system inside each project with:
  - Rich text editor with Markdown support
  - Code syntax highlighting blocks, tables, and embedded images
  - Nested page structures
  - Search functionality and version history

### 8. Communication & Meetings
- **Team Chat**: Project channels, direct messaging, threaded conversations, @mentions, emoji reactions, and file sharing.
- **Real-Time Communication (Bonus)**: WebSocket-powered instant messaging.
- **Meetings**: Create meetings with agenda, participants, notes, action items, and calendar invites. Maintain historical logs of past meetings.

### 9. File & Time Tracking
- **File Management**: Upload images, PDFs, videos, ZIP archives, and documents. Organized with folder structures, file versioning, preview options, and downloads.
- **Time Logs**:
  - **Members**: Start/stop timers, manually log hours, and view daily work logs.
  - **Managers**: View detailed productivity reports, hours logged by project, and overall team utilization.

### 10. Search & Analytics
- **Global Search**: Search terms across projects, tasks, members, wiki pages, chat messages, and files.
- **Analytics**: Project progress rates, sprint velocity tracker, task completion ratios, logged time, workload distribution, and overall project health score.

---

## 🎁 Bonus Requirements & Integrations
- **Third-Party Integrations**: GitHub (pull requests & issues syncing), Google Calendar, Google Drive, Slack, Discord, Zoom, Microsoft Teams.
- **AI Features**: AI task prioritization, sprint planning suggestions, meeting summarization, wiki documentation generator, project risk prediction, workload balancing, automated task estimation, and a workspace chatbot.
- **Collaboration Views**: Interactive Gantt Charts, Mind Map Views, and digital Whiteboard collaboration.
- **PWA**: Progressive Web App support for offline operations.
- **Operations**: Multi-language support, public project pages, email digests, Docker containerization, and automated CI/CD pipelines.

---

## 🔒 Security & Schema Requirements

### Security Hardenings
- Password hashing (bcrypt or Argon2)
- Multi-layered authorization checks and RBAC middleware
- Inbound input validation (Zod) and sanitization (XSS protection)
- Rate limiting on API routes and secure environment variable handling

### Database Entities (Minimum Required Schema)
`Users`, `Organizations`, `Workspaces`, `Roles`, `Permissions`, `Projects`, `Sprints`, `Tasks`, `Subtasks`, `Labels`, `Comments`, `Attachments`, `Wiki Pages`, `Meetings`, `Time Logs`, `Notifications`, `Messages`, `Activity Logs`, `Integrations`, and `Settings`.

---

## 🏆 Judging Criteria & Deliverables

### Judging Criteria Breakdown

```mermaid
pie title Judging Criteria Weighting (%)
    "Core Functionality" : 30
    "UI/UX & User Experience" : 20
    "Code Quality & Architecture" : 15
    "Authentication & Security" : 10
    "Database Design" : 10
    "Performance & Scalability" : 5
    "Innovation & AI Features" : 5
    "Deployment & Documentation" : 5
```

| Criteria | Weight |
| :--- | :--- |
| **Core Functionality** | 30% |
| **UI/UX & User Experience** | 20% |
| **Code Quality & Architecture** | 15% |
| **Authentication & Security** | 10% |
| **Database Design** | 10% |
| **Performance & Scalability** | 5% |
| **Innovation & AI Features** | 5% |
| **Deployment & Documentation** | 5% |

### Expected Deliverables
1. **Public GitHub Repository**: Clean commit history and proper structure.
2. **Live Deployed Application**: Working deployment link.
3. **README.md**: Comprehensive installation, run instructions, and architecture diagrams.
4. **API Documentation**: Detailed Swagger/OpenAPI specifications.
5. **ER Diagram / Database Schema**: Structural database diagram.
6. **Demo Video**: 3–5 minute video explaining functionality.
7. **Test Accounts**: Premade accounts representing each user role.
8. **Environment Variables**: A template `.env.example` file.
9. **DevOps Setup (Bonus)**: Docker configurations and CI/CD workflows.
