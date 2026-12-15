import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  FolderKanban,
  FolderOpen,
  Globe,
  Inbox,
  KanbanSquare,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  ActivityEvent,
  Milestone,
  NotificationItem,
  Organization,
  OrganizationInvitation,
  Project,
  ProjectRequest,
  StoredFileRecord,
  Task,
  UserPrivateContact,
  UserProfile,
} from '../../types/domain.ts';
import {
  getOrganization,
  listActivityLogs,
  listFiles,
  listInvitations,
  listMilestones,
  listMyNotifications,
  listProjectRequests,
  listProjects,
  listTasks,
  listWorkspaceUsers,
  seedDemonstrationScenario,
} from '../../lib/firestore-service.ts';
import { roleLabel, requestStatusColor, projectStatusColor } from '../../lib/utils.ts';
import { TableSkeleton, useFeedback } from '../ui/ToastAndConfirm.tsx';
import { AgencyOverview } from './AgencyOverview.tsx';
import { RequestsInbox } from './RequestsInbox.tsx';
import { RequestDetailWorkbench } from './RequestDetailWorkbench.tsx';
import { ProjectWorkspace } from '../projects/ProjectWorkspace.tsx';
import { KanbanBoard } from '../projects/KanbanBoard.tsx';
import {
  ActivityLogsView,
  ClientsDirectoryView,
  FilesVaultView,
  NotificationsView,
  ProjectsListView,
  ReportsView,
  TeamManagementView,
  WorkspaceSettingsView,
} from './AgencyManagementViews.tsx';

export type AgencyNavId =
  | 'overview'
  | 'requests'
  | 'ai_analyst'
  | 'projects'
  | 'tasks'
  | 'clients'
  | 'team'
  | 'files'
  | 'notifications'
  | 'activity'
  | 'reports'
  | 'settings';

interface NavItemConfig {
  id: AgencyNavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Array<'agency_admin' | 'project_manager' | 'team_member'>;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, roles: ['agency_admin', 'project_manager', 'team_member'] },
  { id: 'requests', label: 'Project Requests', icon: Inbox, roles: ['agency_admin', 'project_manager'] },
  { id: 'ai_analyst', label: 'AI Brief Analyst', icon: Sparkles, roles: ['agency_admin', 'project_manager'] },
  { id: 'projects', label: 'Projects', icon: FolderKanban, roles: ['agency_admin', 'project_manager', 'team_member'] },
  { id: 'tasks', label: 'Task Management', icon: KanbanSquare, roles: ['agency_admin', 'project_manager', 'team_member'] },
  { id: 'clients', label: 'Clients', icon: Building2, roles: ['agency_admin', 'project_manager'] },
  { id: 'team', label: 'Team Members', icon: Users, roles: ['agency_admin', 'project_manager'] },
  { id: 'files', label: 'Files', icon: FolderOpen, roles: ['agency_admin', 'project_manager', 'team_member'] },
  { id: 'notifications', label: 'Notifications', icon: Bell, roles: ['agency_admin', 'project_manager', 'team_member'] },
  { id: 'activity', label: 'Activity Logs', icon: Activity, roles: ['agency_admin', 'project_manager'] },
  { id: 'reports', label: 'Reports', icon: BarChart3, roles: ['agency_admin', 'project_manager'] },
  { id: 'settings', label: 'Settings', icon: Settings, roles: ['agency_admin', 'project_manager', 'team_member'] },
];

interface AgencyDashboardShellProps {
  profile: UserProfile;
  privateContact: UserPrivateContact | null;
  onSignOut: () => void;
  onRefreshProfile: () => Promise<void>;
  onOpenLanding: () => void;
  onStartNewBrief: () => void;
  onPreviewClientPortal: () => void;
}

export function AgencyDashboardShell({
  profile,
  privateContact,
  onSignOut,
  onRefreshProfile,
  onOpenLanding,
  onStartNewBrief,
  onPreviewClientPortal,
}: AgencyDashboardShellProps) {
  const { toast } = useFeedback();

  const [activeNav, setActiveNav] = useState<AgencyNavId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const [loading, setLoading] = useState(true);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const [organization, setOrganization] = useState<Organization | null>(null);
  const [requests, setRequests] = useState<ProjectRequest[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitation[]>([]);
  const [files, setFiles] = useState<StoredFileRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activities, setActivities] = useState<ActivityEvent[]>([]);
  const [tasksByProject, setTasksByProject] = useState<Record<string, Task[]>>({});
  const [milestonesByProject, setMilestonesByProject] = useState<Record<string, Milestone[]>>({});

  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [kanbanProjectId, setKanbanProjectId] = useState<string>('');

  const isManagerOrAdmin = profile.role === 'agency_admin' || profile.role === 'project_manager';

  const visibleNavItems = useMemo(
    () =>
      NAV_ITEMS.filter((item) =>
        item.roles.includes(profile.role as 'agency_admin' | 'project_manager' | 'team_member')
      ),
    [profile.role]
  );

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [orgData, projData, userData, notifData] = await Promise.all([
        getOrganization(),
        listProjects(profile.role, profile.uid, privateContact?.email),
        listWorkspaceUsers(),
        listMyNotifications(profile.uid),
      ]);

      setOrganization(orgData);
      setProjects(projData);
      setUsers(userData);
      setNotifications(notifData);

      if (isManagerOrAdmin) {
        const [reqData, fileData, actData, invData] = await Promise.all([
          listProjectRequests(profile.role, profile.uid, privateContact?.email),
          listFiles(profile.role, profile.uid),
          listActivityLogs(80),
          listInvitations(),
        ]);
        setRequests(reqData);
        setFiles(fileData);
        setActivities(actData);
        setInvitations(invData);
      } else {
        setRequests([]);
        setInvitations([]);
        setActivities([]);
        const fileArrays = await Promise.all(
          projData.map((p) => listFiles(profile.role, profile.uid, { projectId: p.id }))
        );
        setFiles(fileArrays.flat());
      }

      const taskMap: Record<string, Task[]> = {};
      const milestoneMap: Record<string, Milestone[]> = {};
      await Promise.all(
        projData.map(async (p) => {
          const [tList, mList] = await Promise.all([
            listTasks(p.id, false),
            listMilestones(p.id, false),
          ]);
          taskMap[p.id] = tList;
          milestoneMap[p.id] = mList;
        })
      );
      setTasksByProject(taskMap);
      setMilestonesByProject(milestoneMap);

      setKanbanProjectId((prev) => {
        if (prev && projData.some((p) => p.id === prev)) return prev;
        return projData[0]?.id || '';
      });
    } catch (err) {
      console.error('Workspace load error:', err);
      toast(
        'Could not load some workspace records',
        'error',
        err instanceof Error ? err.message : 'Check your connection and retry.'
      );
    } finally {
      setLoading(false);
    }
  }, [profile, isManagerOrAdmin, toast]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  const allTasks = useMemo(() => Object.values(tasksByProject).flat(), [tasksByProject]);
  const allMilestones = useMemo(
    () => Object.values(milestonesByProject).flat(),
    [milestonesByProject]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const selectedRequest = useMemo(
    () => requests.find((r) => r.id === selectedRequestId) || null,
    [requests, selectedRequestId]
  );

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const handleSeedDemo = async () => {
    if (!isManagerOrAdmin) return;
    setSeedingDemo(true);
    try {
      await seedDemonstrationScenario(profile);
      await loadWorkspaceData();
      toast(
        'VIRELEO demonstration workspace created',
        'success',
        'Loaded a sample client brief, AI scope, milestones, and active Kanban project.'
      );
    } catch (err) {
      toast(
        'Unable to seed demonstration data',
        'error',
        err instanceof Error ? err.message : 'Try again.'
      );
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleNavClick = (id: AgencyNavId) => {
    setActiveNav(id);
    setSelectedRequestId(null);
    setSelectedProjectId(null);
    setMobileDrawerOpen(false);
  };

  const handleOpenRequest = (req: ProjectRequest) => {
    setSelectedProjectId(null);
    setSelectedRequestId(req.id);
    setActiveNav('requests');
  };

  const handleOpenProject = (proj: Project) => {
    setSelectedRequestId(null);
    setSelectedProjectId(proj.id);
    setActiveNav('projects');
  };

  const handleOpenProjectById = async (projectId: string) => {
    await loadWorkspaceData();
    setSelectedRequestId(null);
    setSelectedProjectId(projectId);
    setActiveNav('projects');
  };

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return { requests: [] as ProjectRequest[], projects: [] as Project[] };
    return {
      requests: requests
        .filter(
          (r) =>
            r.projectTitle.toLowerCase().includes(q) ||
            r.companyName.toLowerCase().includes(q) ||
            r.referenceCode.toLowerCase().includes(q)
        )
        .slice(0, 5),
      projects: projects
        .filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.clientName.toLowerCase().includes(q) ||
            (p.clientCompany || '').toLowerCase().includes(q)
        )
        .slice(0, 5),
    };
  }, [globalSearch, requests, projects]);

  const breadcrumbTrail = useMemo(() => {
    const currentItem = visibleNavItems.find((n) => n.id === activeNav);
    const trail: Array<{ label: string; onClick?: () => void }> = [
      { label: organization?.name || 'BRIEFORA AI', onClick: () => handleNavClick('overview') },
    ];
    if (currentItem) {
      trail.push({
        label: currentItem.label,
        onClick:
          selectedRequest || selectedProject
            ? () => {
                setSelectedRequestId(null);
                setSelectedProjectId(null);
              }
            : undefined,
      });
    }
    if (selectedRequest) {
      trail.push({ label: selectedRequest.referenceCode });
    } else if (selectedProject) {
      trail.push({ label: selectedProject.name });
    }
    return trail;
  }, [visibleNavItems, activeNav, organization?.name, selectedRequest, selectedProject]);

  const renderSidebarNav = (isMobile = false) => (
    <div className="flex flex-col h-full bg-white border-r border-[#E2E8F0]">
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#E2E8F0] shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick('overview')}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
        >
          <div className="w-8 h-8 rounded-lg bg-[#2563EB] flex items-center justify-center text-white font-display font-bold text-sm shrink-0">
            B
          </div>
          {(!sidebarCollapsed || isMobile) && (
            <div className="min-w-0">
              <p className="font-display font-bold text-sm text-[#0F172A] tracking-tight truncate">
                BRIEFORA AI
              </p>
              <p className="text-[11px] text-[#64748B] truncate">
                {organization?.name || 'Agency Workspace'}
              </p>
            </div>
          )}
        </button>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-md cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="p-1.5 text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-md cursor-pointer"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto p-2.5 space-y-1">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          const badge =
            item.id === 'notifications' && unreadCount > 0
              ? unreadCount
              : item.id === 'requests'
                ? requests.filter((r) => r.status === 'Submitted' || r.status === 'In Review').length
                : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              title={sidebarCollapsed && !isMobile ? item.label : undefined}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[#EFF6FF] text-[#2563EB]'
                  : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#2563EB]' : 'text-[#64748B]'}`} />
                {(!sidebarCollapsed || isMobile) && (
                  <span className="truncate">{item.label}</span>
                )}
              </span>
              {(!sidebarCollapsed || isMobile) && badge > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[#2563EB]/10 text-[#2563EB]">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#E2E8F0] space-y-1.5 shrink-0">
        {isManagerOrAdmin && (
          <button
            type="button"
            onClick={onStartNewBrief}
            className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer`}
            title="New Client Brief"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            {(!sidebarCollapsed || isMobile) && <span>New Client Brief</span>}
          </button>
        )}
        <button
          type="button"
          onClick={onOpenLanding}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#475569] text-xs font-medium transition-colors cursor-pointer"
          title="Public Website"
        >
          <Globe className="w-3.5 h-3.5 shrink-0" />
          {(!sidebarCollapsed || isMobile) && <span>Public Website</span>}
        </button>
      </div>
    </div>
  );

  const renderMainContent = () => {
    if (loading) {
      return (
        <div className="space-y-6">
          <div className="h-8 w-56 bg-[#E2E8F0] rounded animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-white border border-[#E2E8F0] rounded-xl animate-pulse" />
            ))}
          </div>
          <TableSkeleton rows={6} />
        </div>
      );
    }

    if (selectedRequest) {
      return (
        <RequestDetailWorkbench
          request={selectedRequest}
          profile={profile}
          teamUsers={users.filter((u) => u.role !== 'client')}
          onBack={() => setSelectedRequestId(null)}
          onRefreshAll={loadWorkspaceData}
          onOpenConvertedProject={handleOpenProjectById}
        />
      );
    }

    if (selectedProject) {
      return (
        <ProjectWorkspace
          project={selectedProject}
          profile={profile}
          allUsers={users}
          activities={activities.filter(
            (a) => a.entityId === selectedProject.id || a.summary.includes(selectedProject.name)
          )}
          onBack={() => setSelectedProjectId(null)}
          onRefreshProjects={loadWorkspaceData}
        />
      );
    }

    switch (activeNav) {
      case 'overview':
        return (
          <AgencyOverview
            profile={profile}
            requests={requests}
            projects={projects}
            allTasks={allTasks}
            allMilestones={allMilestones}
            users={users}
            activities={activities}
            seedingDemo={seedingDemo}
            onSeedDemo={handleSeedDemo}
            onNavigate={(tab) => handleNavClick(tab as AgencyNavId)}
            onSelectRequest={handleOpenRequest}
            onSelectProject={handleOpenProject}
            onStartNewBrief={onStartNewBrief}
          />
        );

      case 'requests':
        return (
          <RequestsInbox
            requests={requests}
            onSelectRequest={handleOpenRequest}
            onStartNewBrief={onStartNewBrief}
            onSeedDemo={handleSeedDemo}
            seedingDemo={seedingDemo}
          />
        );

      case 'ai_analyst':
        return (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
                  AI Brief Analyst Workbench
                </h1>
                <p className="text-sm text-[#64748B] mt-0.5">
                  Select any client brief to run Gemini structured scope analysis, inspect risks, or approve milestones.
                </p>
              </div>
              <button
                type="button"
                onClick={onStartNewBrief}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer self-start"
              >
                <Plus className="w-4 h-4" />
                Submit New Brief
              </button>
            </div>

            {requests.length === 0 ? (
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-3">
                <Sparkles className="w-8 h-8 text-[#2563EB] mx-auto" />
                <p className="text-sm font-semibold text-[#0F172A]">No briefs awaiting analysis</p>
                <p className="text-xs text-[#64748B] max-w-md mx-auto">
                  Submit a brief through the client intake wizard or load the VIRELEO sample scenario to test Gemini structured scope generation.
                </p>
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleSeedDemo}
                    disabled={seedingDemo}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {seedingDemo ? 'Loading...' : 'Load VIRELEO Sample Scenario'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {requests.map((req) => (
                  <div
                    key={req.id}
                    className="bg-white border border-[#E2E8F0] hover:border-[#2563EB] rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="font-mono text-xs text-[#64748B]">{req.referenceCode}</span>
                        <span
                          className={`text-xs font-medium px-2 py-0.5 rounded-md border ${requestStatusColor(
                            req.status
                          )}`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-base text-[#0F172A]">
                        {req.projectTitle}
                      </h3>
                      <p className="text-xs text-[#64748B] mt-1">
                        {req.companyName} · {req.projectCategory} · {req.budgetRange}
                      </p>
                      <p className="text-xs text-[#475569] mt-2 line-clamp-2">
                        {req.projectDescription}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-[#F1F5F9]">
                      <span className="text-xs text-[#64748B]">
                        {req.draftScope
                          ? `AI Draft ready (${req.draftScope.complexity} complexity)`
                          : 'Not analyzed yet'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenRequest(req)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {req.draftScope ? 'Review & Edit' : 'Analyze Brief'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case 'projects':
        return <ProjectsListView projects={projects} onSelectProject={handleOpenProject} />;

      case 'tasks': {
        const activeKanbanProject = projects.find((p) => p.id === kanbanProjectId) || projects[0] || null;
        return (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
                  Task Management Board
                </h1>
                <p className="text-sm text-[#64748B] mt-0.5">
                  Drag and drop tasks across workflow stages. Progress updates automatically on every transition.
                </p>
              </div>
              {projects.length > 0 && (
                <div className="flex items-center gap-2">
                  <label htmlFor="kanban-project-select" className="text-xs font-medium text-[#64748B]">
                    Project:
                  </label>
                  <select
                    id="kanban-project-select"
                    value={activeKanbanProject?.id || ''}
                    onChange={(e) => setKanbanProjectId(e.target.value)}
                    className="px-3 py-2 text-xs font-medium bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.progressPercent}%)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {!activeKanbanProject ? (
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-[#0F172A]">No active delivery projects yet</p>
                <p className="text-xs text-[#64748B]">
                  Approve a project request scope and convert it into a project to manage tasks on the Kanban board.
                </p>
              </div>
            ) : (
              <KanbanBoard
                project={activeKanbanProject}
                tasks={tasksByProject[activeKanbanProject.id] || []}
                milestones={milestonesByProject[activeKanbanProject.id] || []}
                profile={profile}
                assignableMembers={users.filter((u) => u.role !== 'client')}
                onTasksChanged={loadWorkspaceData}
              />
            )}
          </div>
        );
      }

      case 'clients':
        return <ClientsDirectoryView requests={requests} projects={projects} />;

      case 'team':
        return (
          <TeamManagementView
            profile={profile}
            users={users}
            invitations={invitations}
            allTasks={allTasks}
            onRefresh={loadWorkspaceData}
          />
        );

      case 'files':
        return <FilesVaultView files={files} />;

      case 'notifications':
        return (
          <NotificationsView notifications={notifications} onRefresh={loadWorkspaceData} />
        );

      case 'activity':
        return <ActivityLogsView activities={activities} />;

      case 'reports':
        return <ReportsView projects={projects} allTasks={allTasks} users={users} />;

      case 'settings':
        return (
          <WorkspaceSettingsView
            profile={profile}
            privateContact={privateContact}
            organization={organization}
            onRefreshProfile={onRefreshProfile}
            onRefreshOrg={loadWorkspaceData}
          />
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarNav(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative w-64 max-w-[82vw] h-full z-10">{renderSidebarNav(true)}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Breadcrumbs */}
            <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs min-w-0">
              {breadcrumbTrail.map((crumb, idx) => (
                <React.Fragment key={`${crumb.label}-${idx}`}>
                  {idx > 0 && <span className="text-[#CBD5E1]">/</span>}
                  {crumb.onClick ? (
                    <button
                      type="button"
                      onClick={crumb.onClick}
                      className="text-[#64748B] hover:text-[#0F172A] truncate cursor-pointer"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span className="font-semibold text-[#0F172A] truncate">{crumb.label}</span>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Global Search */}
            <div className="relative hidden md:block w-64 lg:w-72">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                placeholder="Search briefs, codes, projects..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:bg-white focus:border-[#2563EB] focus:outline-none"
              />
              {searchFocused && globalSearch.trim().length > 0 && (
                <div className="absolute right-0 mt-1.5 w-80 bg-white border border-[#E2E8F0] rounded-xl shadow-lg p-2 z-50">
                  {searchResults.requests.length === 0 && searchResults.projects.length === 0 ? (
                    <p className="text-xs text-[#64748B] p-3 text-center">No matching records</p>
                  ) : (
                    <div className="space-y-2">
                      {searchResults.requests.length > 0 && (
                        <div>
                          <p className="text-[11px] font-semibold text-[#64748B] px-2 py-1">
                            Project Requests
                          </p>
                          {searchResults.requests.map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onMouseDown={() => {
                                handleOpenRequest(r);
                                setGlobalSearch('');
                              }}
                              className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-[#F8FAFC] flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-[#0F172A] truncate">
                                  {r.projectTitle}
                                </p>
                                <p className="text-[11px] text-[#64748B] truncate">
                                  {r.referenceCode} · {r.companyName}
                                </p>
                              </div>
                              <FileText className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.projects.length > 0 && (
                        <div>
                          <p className="text-[11px] font-semibold text-[#64748B] px-2 py-1">
                            Projects
                          </p>
                          {searchResults.projects.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onMouseDown={() => {
                                handleOpenProject(p);
                                setGlobalSearch('');
                              }}
                              className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-[#F8FAFC] flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-[#0F172A] truncate">
                                  {p.name}
                                </p>
                                <p className="text-[11px] text-[#64748B] truncate">
                                  {p.clientCompany || p.clientName}
                                </p>
                              </div>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded border ${projectStatusColor(
                                  p.status
                                )}`}
                              >
                                {p.status}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {isManagerOrAdmin && (
              <button
                type="button"
                onClick={onPreviewClientPortal}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#475569] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg cursor-pointer"
                title="Preview the isolated Client Portal"
              >
                <Eye className="w-3.5 h-3.5" />
                Client View
              </button>
            )}

            {/* Notifications Bell */}
            <button
              type="button"
              onClick={() => handleNavClick('notifications')}
              className="relative p-2 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-mono font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((o) => !o)}
                className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-lg hover:bg-[#F8FAFC] border border-transparent hover:border-[#E2E8F0] transition-colors cursor-pointer"
              >
                <div className="w-7 h-7 rounded-full bg-[#0F172A] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {profile.displayName.slice(0, 1).toUpperCase()}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-semibold text-[#0F172A] leading-tight max-w-[120px] truncate">
                    {profile.displayName}
                  </p>
                  <p className="text-[11px] text-[#64748B] leading-tight">
                    {roleLabel(profile.role)}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
              </button>

              {profileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setProfileMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 w-56 bg-white border border-[#E2E8F0] rounded-xl shadow-lg py-1.5 z-50">
                    <div className="px-3 py-2 border-b border-[#F1F5F9]">
                      <p className="text-xs font-semibold text-[#0F172A] truncate">
                        {profile.displayName}
                      </p>
                      <p className="text-[11px] text-[#64748B] truncate">
                        {privateContact?.email || roleLabel(profile.role)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        handleNavClick('settings');
                      }}
                      className="w-full text-left px-3 py-2 text-xs text-[#334155] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5 text-[#64748B]" />
                      Profile & Workspace Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onOpenLanding();
                      }}
                      className="w-full text-left px-3 py-2 text-xs text-[#334155] hover:bg-[#F8FAFC] flex items-center gap-2 cursor-pointer"
                    >
                      <Globe className="w-3.5 h-3.5 text-[#64748B]" />
                      Public Landing Page
                    </button>
                    <div className="my-1 border-t border-[#F1F5F9]" />
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full text-left px-3 py-2 text-xs text-[#DC2626] hover:bg-[#FEF2F2] flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {renderMainContent()}
        </main>
      </div>
    </div>
  );
}
