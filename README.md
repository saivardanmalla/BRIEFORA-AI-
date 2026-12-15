# BRIEFORA AI — Intelligent Client Brief-to-Delivery Workspace

An enterprise-grade SaaS agency management workspace built for the **VIRELEO** internship project. BRIEFORA AI converts unstructured client briefs into structured project scopes, phased delivery plans, milestones, Kanban boards, and a strictly isolated client collaboration portal.

## Architecture Overview

To deliver full-stack execution inside Google AI Studio while preserving every required workflow and security guarantee, BRIEFORA AI uses:

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts, `@dnd-kit/core`, Zod
- **Backend API**: Express + TypeScript (`server.ts`, served on port 3000 with Vite middleware in development)
- **AI Engine**: Server-side Google Gemini API (`@google/genai`) at `POST /api/ai/analyze-brief` with Zod JSON schema validation, prompt-injection delimiters, rate limiting, and explicit Demo Simulator fallback
- **Persistence & Auth**: Firebase Firestore (with strict deployed `firestore.rules` enforcing 5-role RBAC, PII isolation, client visibility boundaries, and immutable audit logs) + Firebase Authentication, plus a normalized 20-table **PostgreSQL / Supabase reference migration** (`supabase/migrations/001_briefora_postgresql_schema.sql`) for teams deploying directly onto Supabase/Vercel
- **Private Document Vault**: Server-side magic-byte validated uploads (`POST /api/files/upload`) stored outside webroot (`./private_uploads`) and retrieved exclusively through short-lived HMAC-SHA256 signed URLs (`POST /api/files/sign-download` -> `GET /api/files/download`)

## User Roles & Access Control

| Role | Capabilities |
|---|---|
| **Visitor** | Browse public site, submit 6-step client brief with attachments, receive `BRF-YYYY-XXXXXX` reference code, track non-PII status |
| **Client** | Isolated Client Portal: own requests, clarification Q&A, approved scopes, published milestones, client progress updates, shared files |
| **Team Member** | Assigned projects, Kanban task updates, work evidence comments, blocker reporting |
| **Project Manager** | Request inbox, Gemini AI Brief Analyst, edit draft requirements, request clarifications, approve/reject scopes, convert approved requests into projects, publish client updates |
| **Agency Admin** | Full organization governance, team invitations, role assignment, audit logs, workspace settings, delivery analytics |

## Environment Variables

Configure in `.env` (see `.env.example`):

- `GEMINI_API_KEY` — Google Gemini API key (server-side only; never exposed to browser)
- `APP_URL` — Public base URL of the deployed workspace

## Local Development & Verification

```bash
npm install
npm run dev          # Starts Express + Vite on http://localhost:3000
npm run lint         # TypeScript strict typecheck (tsc --noEmit)
npm run lint:rules   # Validates firestore.rules via @firebase/eslint-plugin-security-rules
npm run build        # Production Vite bundle
```

## Documentation & Reference Artifacts

- `docs/BRIEFORA_DOCUMENTATION.md` — ER diagram, system architecture, API reference, AI governance workflow, security architecture, presentation outline, 7-day report templates, and 5–8 minute live demo script
- `supabase/migrations/001_briefora_postgresql_schema.sql` — Normalized PostgreSQL DDL + RLS policies
- `firebase-blueprint.json` — Firestore schema & collection map
- `firestore.rules` — Deployed backend RBAC & isolation security rules
- `security_spec.md` & `firestore.rules.test.ts` — Security invariants and adversarial test specifications
