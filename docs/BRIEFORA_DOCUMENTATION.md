# BRIEFORA AI — Complete System Documentation & Internship Deliverables

## 1. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
  ORGANIZATIONS ||--o{ USERS : contains
  ORGANIZATIONS ||--o{ PROJECT_REQUESTS : receives
  ORGANIZATIONS ||--o{ PROJECTS : delivers
  PROJECT_REQUESTS ||--|| REQUEST_TRACKERS : tracks_publicly
  PROJECT_REQUESTS ||--o{ BRIEF_AI_RUNS : generates
  PROJECT_REQUESTS ||--o{ CLARIFICATIONS : resolves
  PROJECT_REQUESTS ||--o| PROJECTS : converts_to
  PROJECTS ||--o{ MILESTONES : schedules
  PROJECTS ||--o{ TASKS : executes
  MILESTONES ||--o{ TASKS : groups
  PROJECTS ||--o{ COMMENTS : discusses
  PROJECTS ||--o{ PROJECT_UPDATES : publishes
  PROJECTS ||--o{ FILES : stores
  USERS ||--o{ NOTIFICATIONS : receives
  ORGANIZATIONS ||--o{ ACTIVITY_LOGS : audits
```

## 2. System Architecture

```mermaid
flowchart LR
  Browser[React 19 + TypeScript SPA] -->|Firebase ID Token| Express[Express Node.js API /server.ts]
  Express -->|Server-side SDK + Prompt Delimiters| Gemini[Google Gemini API]
  Express -->|Magic-Byte Check + HMAC Signed URLs| Vault[Private Upload Storage]
  Browser -->|Authorized Queries & Writes| Firestore[(Cloud Firestore + Deployed RBAC Rules)]
  Browser -->|OAuth Sign-In| Auth[Firebase Authentication]
```

## 3. Backend API Documentation

### `GET /api/health`
- **Auth**: Public
- **Response**: `{ "ok": true, "service": "briefora-ai-server", "timestamp": "..." }`

### `POST /api/ai/analyze-brief`
- **Auth**: Required (`Authorization: Bearer <Firebase ID Token>`), verified cryptographically via Firebase Admin SDK.
- **Rate Limit**: 20 requests / 15 minutes per verified UID.
- **Input**: Zod-validated client brief fields + optional `demoMode: boolean` (explicit opt-in fallback).
- **Behavior**: Wraps untrusted client brief fields in `<untrusted_client_brief>` delimiters, invokes Google Gemini with structured JSON schema output, validates output with `AiBriefAnalysisSchema`, and returns structured requirements (`Client` vs `AI Suggested`), risks, dependencies, clarification questions, complexity rating, and phased milestone/task drafts.

### `POST /api/files/upload`
- **Auth**: Optional for visitor brief attachments (strictly limited to `Brief Reference`), required for internal/project files.
- **Security**: Validates MIME type and actual file magic bytes (PDF, DOCX, PNG, JPG only), enforces 10 MB limit, saves using randomized UUID filenames inside confined `./private_uploads` directory.

### `POST /api/files/sign-download` & `GET /api/files/download`
- **Auth**: Required on `sign-download`; issues a 5-minute HMAC-SHA256 signed URL checked with `crypto.timingSafeEqual` and path-traversal confinement on `download`.

## 4. AI Brief Analyst Governance Workflow

1. **Client Intake** -> Visitor or logged-in client submits the 6-step wizard and receives a unique `BRF-YYYY-XXXXXX` code.
2. **Gemini Analysis** -> Project Manager triggers **Analyze with Gemini AI**. The result is saved in `brief_ai_runs` and attached as an editable draft clearly labeled `"AI-generated draft — human review required."`
3. **Human Review & Editing** -> Manager edits/adds/deletes requirements, marks client vs AI-suggested items, records internal notes, and sends clarification questions to the client.
4. **Versioned Scope Approval** -> Only an Agency Admin or Project Manager can approve the scope, incrementing `approvedScopeVersion` and recording approver UID + timestamp.
5. **Atomic Conversion** -> Converting an approved brief atomically creates the `Project`, `Milestones`, and initial `Tasks`, sets `convertedProjectId`, and prevents duplicate conversions.

## 5. Security Architecture Summary

- **Zero Client-Side AI Keys**: `GEMINI_API_KEY` is accessed strictly inside `server.ts`.
- **RBAC Enforcement**: Enforced in deployed `firestore.rules` (not merely UI hiding). Self-escalation to `agency_admin` or `project_manager` is rejected by rules.
- **PII Segregation**: Private contact fields (`email`, `phone`, `companyName`) are stored in `/user_private/{uid}` restricted to owner + admin. Public visitor tracking uses `/request_trackers/{referenceCode}` with `allow list: if false` and zero PII.
- **Client Visibility Wall**: Clients cannot read internal comments (`visibility == 'internal'`), internal files, internal milestones (`clientVisible == false`), or internal request notes/draft risks.
- **Immutable Audit Logs**: `activity_logs` rules enforce `allow update, delete: if false;`.

## 6. Presentation Outline (VIRELEO Internship Defense)

1. **Problem Statement**: Why agencies lose hours converting unstructured client emails into scoped delivery plans.
2. **Solution Overview**: BRIEFORA AI unified lifecycle (Intake -> Gemini Analyst -> Human Approval -> Kanban Delivery -> Client Portal).
3. **Architecture & Security**: Full-stack TypeScript design, RBAC matrix, prompt-injection defense, private file vault, immutable audit trail.
4. **Live Walkthrough**: 6-step intake, Gemini analysis, manager edit/approval, atomic project conversion, Kanban drag-and-drop, isolated Client Portal.
5. **Engineering Trade-offs & Future Roadmap**: Real-time notifications, PostgreSQL/Supabase migration readiness, CI/CD Playwright E2E suite.

## 7. Seven-Day Internship Progress Report Templates

- **Day 1 — Architecture & Data Modeling**: Defined 5-role RBAC matrix, 20-table relational schema, Firestore blueprint, and security invariants.
- **Day 2 — Auth, Security Rules & Private Storage**: Implemented Firebase Auth sync, deployed linted `firestore.rules`, and built magic-byte validated private uploads with signed download URLs.
- **Day 3 — Public SaaS Site & 6-Step Intake Wizard**: Built landing page, Zod-validated 6-step client wizard, reference ID generator, and non-PII visitor tracker.
- **Day 4 — Server-Side Gemini AI Brief Analyst**: Integrated `@google/genai` with structured JSON schema, prompt-injection delimiters, run history, and human-in-the-loop editing.
- **Day 5 — Scope Approval & Atomic Project Conversion**: Implemented clarification Q&A, versioned scope approval, and atomic project + milestone + task creation.
- **Day 6 — Delivery Workspace, Kanban & Client Portal**: Built 8-tab Project Workspace, `@dnd-kit/core` 5-column Kanban board, progress auto-calculation, and strictly isolated Client Portal.
- **Day 7 — Analytics, Security Audit & Final Verification**: Completed Recharts reporting, audit logs, VIRELEO sample scenario seeding, rule linting, TypeScript checks, and end-to-end verification.

## 8. 5–8 Minute Live Demonstration Script

1. **0:00–1:00 (Public Experience)**: Open BRIEFORA AI landing page, highlight value proposition, click **Start a Project**, load the sample VIRELEO brief in the 6-step wizard, submit, and copy the `BRF-...` code into **Track Request**.
2. **1:00–2:30 (AI Brief Analyst)**: Sign in as Agency Admin (`mallasaivardan@gmail.com`), open the submitted brief in **Project Requests**, run **Analyze with Gemini AI**, inspect structured `Client` vs `AI Suggested` requirements, risks, and phases.
3. **2:30–4:00 (Human Governance & Conversion)**: Edit a requirement inline, ask a clarification question, click **Approve Scope** (v1), and click **Convert to Project** to generate milestones and Kanban tasks automatically.
4. **4:00–5:30 (Kanban Delivery)**: Open the newly created project, drag tasks across `Backlog -> To Do -> In Progress -> Done` to show automatic progress bar recalculation, report a blocker, and publish a client-visible progress update.
5. **5:30–7:00 (Isolated Client Portal & Audit Logs)**: Click **Client View** to demonstrate that clients see only approved scope, published milestones, updates, and client messages (never internal notes or draft risks). Return to **Activity Logs** to show the immutable audit trail.
