# BRIEFORA AI — Security Specification & Threat Model (Phase 0 TDD)

## 1. Core Data Invariants
1. **Privilege Escalation Prevention**: A newly registered user cannot assign themselves `agency_admin`, `project_manager`, or `team_member` roles. Self-registration is locked to `client` (except the verified bootstrapped owner account). Only an active `agency_admin` may mutate user roles or membership status.
2. **Cross-Client Isolation**: Client A (`clientUid: A`) must NEVER read, list, or mutate Client B's `project_requests`, `projects`, `milestones`, `tasks`, `comments`, `files`, or `notifications`.
3. **Internal Visibility Wall**: Clients may NEVER read `comments` where `visibility == 'internal'`, `milestones` where `clientVisible == false`, `tasks` where `clientVisible == false`, `ai_runs` (internal risk/effort drafts), or `activity_logs`.
4. **Human-in-the-Loop Governance**: `team_member` and `client` roles can NEVER approve a `project_request` scope, convert a request into a project, or publish client `project_updates`.
5. **No Duplicate Project Conversion**: Once a `project_request` reaches terminal status `Converted` (or `Rejected`), non-admin writes are blocked and `convertedProjectId` is immutable.
6. **Master Gate Relational Sync**: All subcollections (`milestones`, `tasks`, `comments`, `updates`, `clarifications`) validate membership and client ownership against their parent document (`projects/{projectId}` or `project_requests/{requestId}`).
7. **PII Isolation**: User contact PII (`email`, `phone`, `companyName`) is isolated in `/users/{userId}/private/contact`, readable only by the user or an `agency_admin`. Public request tracking uses a separate non-PII `/request_trackers/{referenceCode}` document with `allow list: if false`.
8. **Immutable Audit Trail**: `/activity_logs/{logId}` denies all `update` and `delete` operations and restricts reads strictly to active agency staff.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Assigned Admin**: `POST /users/{uid}` with `{ role: "agency_admin" }` by unprivileged user.
2. **Role Escalation Update**: `PATCH /users/{uid}` changing `role` from `"client"` to `"project_manager"` by self.
3. **Shadow Field Injection**: `PATCH /projects/{pid}/tasks/{tid}` injecting `{ isAdminOverride: true }`.
4. **Cross-Client Request Read**: Client A calling `get` or `list` on `/project_requests` belonging to Client B.
5. **Cross-Client Project Read**: Client A calling `get` on `/projects/{projectB}`.
6. **Internal Comment Exfiltration**: Client A reading `/projects/{projectA}/comments/{internalComment}` where `visibility == "internal"`.
7. **Team Member Scope Approval**: `team_member` updating `/project_requests/{rid}` to `{ status: "Approved" }`.
8. **Client Project Creation**: `client` creating `/projects/{pid}` directly without manager conversion.
9. **ID Poisoning**: Creating a document with a 500-character or special-character document ID (`../../admin`).
10. **PII Snooping**: `team_member` or `client` reading `/users/{otherUid}/private/contact`.
11. **Audit Log Tampering**: Any user attempting `update` or `delete` on `/activity_logs/{logId}`.
12. **Public Tracker Enumeration**: Unauthenticated visitor running `list` on `/request_trackers` or `/project_requests`.
