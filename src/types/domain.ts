import { z } from 'zod';

export type UserRole = 'agency_admin' | 'project_manager' | 'team_member' | 'client';

export type ProjectCategory =
  | 'Website'
  | 'Web Application'
  | 'Mobile Application'
  | 'SaaS'
  | 'AI Automation'
  | 'E-commerce'
  | 'API Integration'
  | 'Other';

export const PROJECT_CATEGORIES: ProjectCategory[] = [
  'Website',
  'Web Application',
  'Mobile Application',
  'SaaS',
  'AI Automation',
  'E-commerce',
  'API Integration',
  'Other',
];

export type RequestUrgency = 'Standard' | 'Priority' | 'Urgent' | 'Flexible';
export const REQUEST_URGENCIES: RequestUrgency[] = ['Standard', 'Priority', 'Urgent', 'Flexible'];

export type RequestStatus =
  | 'Submitted'
  | 'Analysing'
  | 'Needs Clarification'
  | 'In Review'
  | 'Approved'
  | 'Rejected'
  | 'Converted';

export const REQUEST_STATUSES: RequestStatus[] = [
  'Submitted',
  'Analysing',
  'Needs Clarification',
  'In Review',
  'Approved',
  'Rejected',
  'Converted',
];

export type ProjectStatus = 'Planned' | 'In Progress' | 'On Hold' | 'Completed' | 'Archived';
export const PROJECT_STATUSES: ProjectStatus[] = ['Planned', 'In Progress', 'On Hold', 'Completed', 'Archived'];

export type ProjectHealth = 'On Track' | 'At Risk' | 'Delayed';

export type MilestoneStatus = 'Planned' | 'In Progress' | 'Completed';

export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';
export const TASK_PRIORITIES: TaskPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

export type TaskStatus = 'Backlog' | 'To Do' | 'In Progress' | 'In Review' | 'Done';
export const TASK_STATUSES: TaskStatus[] = ['Backlog', 'To Do', 'In Progress', 'In Review', 'Done'];

export type FileCategory =
  | 'requirement'
  | 'reference'
  | 'design'
  | 'task_attachment'
  | 'evidence'
  | 'deliverable';

export type NotificationType =
  | 'request_submitted'
  | 'clarification_asked'
  | 'clarification_answered'
  | 'scope_approved'
  | 'project_created'
  | 'task_assigned'
  | 'milestone_completed'
  | 'progress_published';

// =========================================================================
// Structured AI Brief Analyst Schema (Zod Verified on Server & Client)
// =========================================================================
export const AiRequirementSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().min(4).max(800),
  priority: z.enum(['Must', 'Should', 'Could', 'Wont']),
  source: z.enum(['Client', 'AI Suggested']),
});

export const AiRiskSchema = z.object({
  risk: z.string().min(3).max(400),
  mitigation: z.string().min(3).max(500),
});

export const AiPhaseTaskSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().min(3).max(800),
  priority: z.enum(['Low', 'Medium', 'High', 'Urgent']),
  acceptance_criteria: z.array(z.string().min(2).max(240)).max(8),
});

export const AiPhaseSchema = z.object({
  name: z.string().min(2).max(140),
  objective: z.string().min(3).max(500),
  dependency_notes: z.array(z.string().min(2).max(240)).max(8),
  tasks: z.array(AiPhaseTaskSchema).min(1).max(10),
});

export const AiBriefAnalysisSchema = z.object({
  brief_summary: z.string().min(10).max(2000),
  business_goal: z.string().min(5).max(1000),
  target_users: z.array(z.string().min(2).max(140)).min(1).max(12),
  requirements: z.array(AiRequirementSchema).min(1).max(30),
  missing_information: z.array(z.string().min(2).max(300)).max(15).optional().default([]),
  clarification_questions: z.array(z.string().min(3).max(350)).max(15),
  assumptions: z.array(z.string().min(3).max(350)).max(15),
  risks: z.array(AiRiskSchema).max(15),
  dependencies: z.array(z.string().min(2).max(300)).max(15),
  complexity: z.enum(['Low', 'Medium', 'High']),
  suggested_phases: z.array(AiPhaseSchema).min(1).max(8),
});

export type AiRequirement = z.infer<typeof AiRequirementSchema>;
export type AiRisk = z.infer<typeof AiRiskSchema>;
export type AiPhaseTask = z.infer<typeof AiPhaseTaskSchema>;
export type AiPhase = z.infer<typeof AiPhaseSchema>;
export type AiBriefAnalysis = z.infer<typeof AiBriefAnalysisSchema>;

// =========================================================================
// Client Intake Wizard Validation Schema (Synchronized with firebase-blueprint)
// =========================================================================
export const ClientIntakeSchema = z.object({
  clientName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  clientEmail: z.string().trim().email('Please enter a valid email address').max(180),
  clientPhone: z.string().trim().max(40).optional().default(''),
  companyName: z.string().trim().min(1, 'Company or organization name is required').max(140),
  industry: z.string().trim().max(100).optional().default(''),
  projectTitle: z.string().trim().min(3, 'Project title must be at least 3 characters').max(160),
  projectCategory: z.enum([
    'Website',
    'Web Application',
    'Mobile Application',
    'SaaS',
    'AI Automation',
    'E-commerce',
    'API Integration',
    'Other',
  ]),
  projectDescription: z.string().trim().min(10, 'Please describe your project (minimum 10 characters)').max(6000),
  businessObjectives: z.string().trim().max(3000).optional().default(''),
  problemStatement: z.string().trim().max(3000).optional().default(''),
  targetAudience: z.string().trim().max(1500).optional().default(''),
  requiredFeatures: z.string().trim().max(4000).optional().default(''),
  optionalFeatures: z.string().trim().max(3000).optional().default(''),
  integrations: z.string().trim().max(2000).optional().default(''),
  technicalPreferences: z.string().trim().max(2000).optional().default(''),
  existingSystems: z.string().trim().max(2000).optional().default(''),
  constraints: z.string().trim().max(2000).optional().default(''),
  budgetRange: z.string().trim().max(80).optional().default(''),
  preferredDeadline: z.string().trim().max(40).optional().default(''),
  urgency: z.enum(['Standard', 'Priority', 'Urgent', 'Flexible']),
  additionalInfo: z.string().trim().max(3000).optional().default(''),
});

export type ClientIntakeInput = z.infer<typeof ClientIntakeSchema>;

// =========================================================================
// Domain Entity Interfaces (Firestore Documents)
// =========================================================================
export interface Organization {
  id: string;
  name: string;
  slug: string;
  primaryEmail?: string;
  defaultCurrency?: string;
  requireHumanApproval: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  id: string;
  uid: string;
  displayName: string;
  role: UserRole;
  status: 'active' | 'inactive';
  organizationId: string;
  title?: string;
  avatarUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateContact {
  uid: string;
  email: string;
  phone?: string;
  companyName?: string;
  industry?: string;
  updatedAt?: unknown;
}

export interface OrganizationInvitation {
  id: string;
  organizationId: string;
  email: string;
  displayName?: string;
  role: UserRole;
  title?: string;
  status: 'pending' | 'accepted' | 'revoked';
  invitedByUid: string;
  createdAt?: unknown;
}

export interface ProjectRequest {
  id: string;
  organizationId: string;
  referenceCode: string;
  idempotencyKey: string;
  clientUid?: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  companyName: string;
  industry?: string;
  projectTitle: string;
  projectCategory: ProjectCategory;
  projectDescription: string;
  businessObjectives?: string;
  problemStatement?: string;
  targetAudience?: string;
  requiredFeatures?: string;
  optionalFeatures?: string;
  integrations?: string;
  technicalPreferences?: string;
  existingSystems?: string;
  constraints?: string;
  budgetRange?: string;
  preferredDeadline?: string;
  urgency: RequestUrgency;
  additionalInfo?: string;
  status: RequestStatus;
  briefVersion: number;
  internalNotes?: string;
  draftScope?: AiBriefAnalysis;
  approvedScopeVersion?: number;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: unknown;
  rejectionReason?: string;
  convertedProjectId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RequestTracker {
  referenceCode: string;
  requestId: string;
  projectTitle: string;
  projectCategory: string;
  status: RequestStatus;
  updatedAt?: unknown;
}

export interface BriefAiRun {
  id: string;
  requestId: string;
  provider: string;
  modelName: string;
  mode: 'live' | 'demo';
  executionStatus: 'completed' | 'failed';
  briefVersion: number;
  output?: AiBriefAnalysis;
  errorMessage?: string;
  createdByUid: string;
  createdAt?: unknown;
}

export interface ClarificationItem {
  id: string;
  requestId: string;
  question: string;
  answer?: string;
  status: 'open' | 'answered';
  askedByUid: string;
  askedByName: string;
  answeredByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Project {
  id: string;
  organizationId: string;
  requestId: string;
  referenceCode?: string;
  name: string;
  description?: string;
  category?: string;
  clientUid?: string;
  clientEmail?: string;
  clientName: string;
  clientCompany?: string;
  managerUid: string;
  managerName: string;
  memberUids: string[];
  approvedScopeSummary?: string;
  approvedRequirements?: AiRequirement[];
  approvedScopeVersion?: number;
  status: ProjectStatus;
  health: ProjectHealth;
  startDate?: string;
  targetDate?: string;
  progressPercent: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Milestone {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  targetDate?: string;
  status: MilestoneStatus;
  progressPercent: number;
  clientVisible: boolean;
  orderIndex: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Task {
  id: string;
  projectId: string;
  milestoneId?: string;
  title: string;
  description?: string;
  assigneeUid?: string;
  assigneeName?: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate?: string;
  acceptanceCriteria?: string[];
  isBlocked: boolean;
  blockerNote?: string;
  clientVisible: boolean;
  orderIndex: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommentItem {
  id: string;
  projectId: string;
  taskId?: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  body: string;
  visibility: 'internal' | 'client';
  createdAt?: unknown;
}

export interface ProjectUpdate {
  id: string;
  projectId: string;
  title: string;
  summary: string;
  progressPercent: number;
  publishedByUid: string;
  publishedByName: string;
  createdAt?: unknown;
}

export interface StoredFileRecord {
  id: string;
  organizationId: string;
  requestId?: string;
  projectId?: string;
  taskId?: string;
  clientUid?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  category: FileCategory;
  storageKey: string;
  uploadedByUid?: string;
  uploadedByName: string;
  clientVisible: boolean;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  recipientUid: string;
  type: NotificationType;
  title: string;
  message: string;
  linkPath?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface ActivityEvent {
  id: string;
  organizationId: string;
  actorUid?: string;
  actorName: string;
  actorRole: string;
  eventType: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt?: unknown;
}
