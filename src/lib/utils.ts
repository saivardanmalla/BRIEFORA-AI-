import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type {
  MilestoneStatus,
  ProjectHealth,
  ProjectStatus,
  RequestStatus,
  TaskPriority,
  TaskStatus,
  UserRole,
} from '../types/domain.ts';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function roleLabel(role: UserRole): string {
  switch (role) {
    case 'agency_admin':
      return 'Agency Admin';
    case 'project_manager':
      return 'Project Manager';
    case 'team_member':
      return 'Team Member';
    case 'client':
      return 'Client';
  }
}

export function requestStatusColor(status: RequestStatus): string {
  switch (status) {
    case 'Submitted':
      return 'text-[#2563EB]';
    case 'Analysing':
      return 'text-[#0284C7]';
    case 'Needs Clarification':
      return 'text-[#D97706]';
    case 'In Review':
      return 'text-[#4F46E5]';
    case 'Approved':
      return 'text-[#16A34A]';
    case 'Rejected':
      return 'text-[#DC2626]';
    case 'Converted':
      return 'text-[#0F766E]';
  }
}

export function projectStatusColor(status: ProjectStatus): string {
  switch (status) {
    case 'Planned':
      return 'text-[#64748B]';
    case 'In Progress':
      return 'text-[#2563EB]';
    case 'On Hold':
      return 'text-[#D97706]';
    case 'Completed':
      return 'text-[#16A34A]';
    case 'Archived':
      return 'text-[#475569]';
  }
}

export function projectHealthColor(health: ProjectHealth): string {
  switch (health) {
    case 'On Track':
      return 'text-[#16A34A]';
    case 'At Risk':
      return 'text-[#D97706]';
    case 'Delayed':
      return 'text-[#DC2626]';
  }
}

export function priorityColor(priority: TaskPriority): string {
  switch (priority) {
    case 'Urgent':
      return 'text-[#DC2626] font-semibold';
    case 'High':
      return 'text-[#D97706] font-semibold';
    case 'Medium':
      return 'text-[#2563EB] font-medium';
    case 'Low':
      return 'text-[#64748B]';
  }
}

export function milestoneStatusColor(status: MilestoneStatus): string {
  switch (status) {
    case 'Completed':
      return 'text-[#16A34A]';
    case 'In Progress':
      return 'text-[#2563EB]';
    case 'Planned':
      return 'text-[#64748B]';
  }
}

export function taskStatusColor(status: TaskStatus): string {
  switch (status) {
    case 'Done':
      return 'text-[#16A34A]';
    case 'In Review':
      return 'text-[#0284C7]';
    case 'In Progress':
      return 'text-[#2563EB]';
    case 'To Do':
      return 'text-[#475569]';
    case 'Backlog':
      return 'text-[#64748B]';
  }
}

export function isOverdue(dateStr?: string, status?: string): boolean {
  if (!dateStr || status === 'Done' || status === 'Completed' || status === 'Archived') {
    return false;
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return d < today;
}
