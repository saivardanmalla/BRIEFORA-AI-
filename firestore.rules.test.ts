/**
 * BRIEFORA AI — Security Rules Verification Specification (Dirty Dozen Suite)
 *
 * Run against the Firebase Emulator Suite (`@firebase/rules-unit-testing`) when
 * executing CI security regression checks. Mirrors the invariants in security_spec.md.
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  actor: 'visitor' | 'client_a' | 'team_member' | 'project_manager' | 'agency_admin';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'ALLOW' | 'DENY';
  rationale: string;
}

export const SECURITY_TEST_MATRIX: SecurityTestCase[] = [
  {
    id: 'SEC-01',
    name: 'Visitor cannot enumerate request_trackers collection',
    actor: 'visitor',
    operation: 'list',
    path: '/request_trackers',
    expected: 'DENY',
    rationale: 'Prevents bulk scraping of client reference codes.',
  },
  {
    id: 'SEC-02',
    name: 'Visitor can lookup exact non-PII reference code',
    actor: 'visitor',
    operation: 'get',
    path: '/request_trackers/BRF-2026-104821',
    expected: 'ALLOW',
    rationale: 'Supports visitor status tracking without exposing PII.',
  },
  {
    id: 'SEC-03',
    name: 'Client cannot self-escalate role to agency_admin on profile creation',
    actor: 'client_a',
    operation: 'create',
    path: '/users/client_a_uid',
    expected: 'DENY',
    rationale: 'Role escalation is blocked in firestore.rules.',
  },
  {
    id: 'SEC-04',
    name: 'Client cannot read another user private contact record',
    actor: 'client_a',
    operation: 'get',
    path: '/user_private/other_uid',
    expected: 'DENY',
    rationale: 'PII is isolated to owner and agency_admin.',
  },
  {
    id: 'SEC-05',
    name: 'Client cannot read internal project comments',
    actor: 'client_a',
    operation: 'get',
    path: '/projects/proj_1/comments/internal_comment_1',
    expected: 'DENY',
    rationale: 'Clients may only read comments where visibility == "client".',
  },
  {
    id: 'SEC-06',
    name: 'Client cannot read unpublished internal milestones',
    actor: 'client_a',
    operation: 'get',
    path: '/projects/proj_1/milestones/internal_ms_1',
    expected: 'DENY',
    rationale: 'Clients may only view milestones with clientVisible == true.',
  },
  {
    id: 'SEC-07',
    name: 'Client cannot approve their own project request scope',
    actor: 'client_a',
    operation: 'update',
    path: '/project_requests/req_1',
    expected: 'DENY',
    rationale: 'Only Project Managers and Agency Admins can approve scopes.',
  },
  {
    id: 'SEC-08',
    name: 'Team Member cannot delete a project or change project budget/status',
    actor: 'team_member',
    operation: 'delete',
    path: '/projects/proj_1',
    expected: 'DENY',
    rationale: 'Project deletion is restricted to Agency Admin.',
  },
  {
    id: 'SEC-09',
    name: 'Team Member can update status/blockers on assigned project task',
    actor: 'team_member',
    operation: 'update',
    path: '/projects/proj_1/tasks/task_1',
    expected: 'ALLOW',
    rationale: 'Tier-2 payload rule restricts team_member updates to status/blocker/order fields.',
  },
  {
    id: 'SEC-10',
    name: 'Agency Admin cannot modify or delete immutable activity_logs',
    actor: 'agency_admin',
    operation: 'delete',
    path: '/activity_logs/act_1',
    expected: 'DENY',
    rationale: 'Audit logs are strictly append-only (allow update, delete: if false).',
  },
];
