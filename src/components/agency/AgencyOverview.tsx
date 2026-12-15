import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  ArrowRight,
  Sparkles,
  Plus,
  Calendar,
  AlertTriangle,
} from 'lucide-react';
import type {
  ActivityEvent,
  Milestone,
  Project,
  ProjectRequest,
  Task,
  UserProfile,
} from '../../types/domain.ts';
import { formatFirestoreDateTime } from '../../lib/firestore-service.ts';
import { isOverdue, projectStatusColor, requestStatusColor } from '../../lib/utils.ts';

interface AgencyOverviewProps {
  profile: UserProfile;
  requests: ProjectRequest[];
  projects: Project[];
  allTasks: Task[];
  allMilestones: Milestone[];
  users: UserProfile[];
  activities: ActivityEvent[];
  seedingDemo: boolean;
  onSeedDemo: () => void;
  onNavigate: (tab: string) => void;
  onSelectRequest: (req: ProjectRequest) => void;
  onSelectProject: (proj: Project) => void;
  onStartNewBrief: () => void;
}

const PIE_COLORS = ['#2563EB', '#0EA5E9', '#16A34A', '#D97706', '#64748B'];

export function AgencyOverview({
  profile,
  requests,
  projects,
  allTasks,
  allMilestones,
  users,
  activities,
  seedingDemo,
  onSeedDemo,
  onNavigate,
  onSelectRequest,
  onSelectProject,
  onStartNewBrief,
}: AgencyOverviewProps) {
  const isStaff = profile.role === 'agency_admin' || profile.role === 'project_manager';

  const stats = useMemo(() => {
    const totalRequests = requests.length;
    const newRequests = requests.filter((r) => r.status === 'Submitted').length;
    const pendingApprovals = requests.filter(
      (r) => r.status === 'In Review' || r.status === 'Needs Clarification'
    ).length;
    const activeProjects = projects.filter(
      (p) => p.status === 'Planned' || p.status === 'In Progress'
    ).length;
    const completedProjects = projects.filter(
      (p) => p.status === 'Completed' || p.status === 'Archived'
    ).length;
    const overdueTasks = allTasks.filter((t) => isOverdue(t.dueDate, t.status)).length;
    const upcomingMilestones = allMilestones.filter((m) => m.status !== 'Completed').length;
    const activeTeam = users.filter(
      (u) => u.status === 'active' && u.role !== 'client'
    ).length;

    return [
      { label: 'Total Requests', value: totalRequests, note: `${newRequests} new` },
      { label: 'Pending Approvals', value: pendingApprovals, note: 'Human review' },
      { label: 'Active Projects', value: activeProjects, note: `${completedProjects} completed` },
      { label: 'Overdue Tasks', value: overdueTasks, note: `${allTasks.length} total tasks`, alert: overdueTasks > 0 },
      { label: 'Open Milestones', value: upcomingMilestones, note: 'Across projects' },
      { label: 'Active Team', value: activeTeam, note: 'Agency staff' },
    ];
  }, [requests, projects, allTasks, allMilestones, users]);

  const requestPipelineData = useMemo(() => {
    const stages = ['Submitted', 'Needs Clarification', 'In Review', 'Approved', 'Converted'];
    return stages.map((stage) => ({
      name: stage === 'Needs Clarification' ? 'Clarify' : stage,
      count: requests.filter((r) => r.status === stage).length,
    }));
  }, [requests]);

  const projectStatusData = useMemo(() => {
    const statuses = ['Planned', 'In Progress', 'On Hold', 'Completed', 'Archived'];
    return statuses
      .map((s) => ({
        name: s,
        value: projects.filter((p) => p.status === s).length,
      }))
      .filter((d) => d.value > 0);
  }, [projects]);

  const upcomingDeadlines = useMemo(() => {
    return allMilestones
      .filter((m) => m.status !== 'Completed' && m.targetDate)
      .sort((a, b) => (a.targetDate || '').localeCompare(b.targetDate || ''))
      .slice(0, 5);
  }, [allMilestones]);

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
            Workspace Overview
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Live metrics aggregated directly from authorized agency records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {isStaff && (
            <button
              type="button"
              disabled={seedingDemo}
              onClick={onSeedDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {seedingDemo ? 'Loading Scenario...' : 'Load VIRELEO Demo Scenario'}
            </button>
          )}
          <button
            type="button"
            onClick={onStartNewBrief}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Client Brief
          </button>
        </div>
      </div>

      {/* KPI Metrics Strip (Single-Elevation, Tabular Numerals) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {stats.map((item) => (
          <div
            key={item.label}
            className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col justify-between"
          >
            <p className="text-xs font-medium text-[#64748B] truncate">{item.label}</p>
            <p
              className={`font-mono tabular-nums text-2xl font-bold mt-2 ${
                item.alert ? 'text-[#DC2626]' : 'text-[#0F172A]'
              }`}
            >
              {item.value}
            </p>
            <p className="text-[11px] text-[#64748B] mt-1 truncate">{item.note}</p>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                Brief-to-Approval Pipeline
              </h2>
              <p className="text-xs text-[#64748B]">Requests across intake and human review stages</p>
            </div>
            {isStaff && (
              <button
                type="button"
                onClick={() => onNavigate('requests')}
                className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                Open Inbox <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={requestPipelineData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                Project Status Distribution
              </h2>
              <p className="text-xs text-[#64748B]">Active vs completed delivery portfolio</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              All Projects <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {projectStatusData.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-medium text-[#334155]">No converted projects yet</p>
              <p className="text-xs text-[#64748B] mt-1">
                Approve a client request scope and convert it into a project to populate delivery charts.
              </p>
            </div>
          ) : (
            <div className="h-56 w-full flex items-center">
              <div className="w-1/2 h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={projectStatusData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={45}
                      outerRadius={72}
                      paddingAngle={3}
                    >
                      {projectStatusData.map((entry, idx) => (
                        <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-1/2 space-y-2 text-xs pl-2">
                {projectStatusData.map((d, idx) => (
                  <div key={d.name} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[#334155]">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      {d.name}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#0F172A]">
                      {d.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Operational Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Requests & Active Projects */}
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">
              {isStaff ? 'Recent Project Requests' : 'Assigned Projects'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate(isStaff ? 'requests' : 'projects')}
              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>
          {isStaff ? (
            requests.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-[#0F172A]">No client requests submitted yet</p>
                <p className="text-xs text-[#64748B] mt-1">
                  Load the VIRELEO demo brief or submit a new project brief to begin.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {requests.slice(0, 6).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onSelectRequest(r)}
                    className="w-full px-5 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0F172A] truncate">{r.projectTitle}</p>
                      <p className="text-xs text-[#64748B] mt-0.5 truncate">
                        <span className="font-mono">{r.referenceCode}</span> · {r.companyName} · {r.projectCategory}
                      </p>
                    </div>
                    <span className={`text-xs font-semibold whitespace-nowrap shrink-0 ${requestStatusColor(r.status)}`}>
                      {r.status}
                    </span>
                  </button>
                ))}
              </div>
            )
          ) : projects.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#64748B]">
              No projects assigned to you yet.
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {projects.slice(0, 6).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectProject(p)}
                  className="w-full px-5 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] truncate">{p.name}</p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {p.clientCompany || p.clientName} · {p.progressPercent}% complete
                    </p>
                  </div>
                  <span className={`text-xs font-semibold shrink-0 ${projectStatusColor(p.status)}`}>
                    {p.status}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Milestones & Recent Audit Activity */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                Upcoming Milestone Deadlines
              </h2>
              <Calendar className="w-4 h-4 text-[#64748B]" />
            </div>
            {upcomingDeadlines.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#64748B]">
                No upcoming open milestones scheduled.
              </div>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {upcomingDeadlines.map((m) => {
                  const late = isOverdue(m.targetDate, m.status);
                  return (
                    <div key={m.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#0F172A] truncate">{m.title}</p>
                        <p className="text-xs text-[#64748B] font-mono tabular-nums mt-0.5">
                          Target: {m.targetDate} · {m.progressPercent}%
                        </p>
                      </div>
                      {late && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC2626] shrink-0">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Late
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {isStaff && (
            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                  Recent Audit Activity
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('activity')}
                  className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  Full log
                </button>
              </div>
              {activities.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#64748B]">
                  Audit events will appear here as actions occur.
                </div>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {activities.slice(0, 5).map((ev) => (
                    <div key={ev.id} className="px-5 py-3">
                      <p className="text-xs font-medium text-[#0F172A] leading-snug">{ev.summary}</p>
                      <p className="text-[11px] text-[#64748B] mt-1">
                        {ev.actorName} · {formatFirestoreDateTime(ev.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
