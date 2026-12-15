import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import {
  Check,
  Download,
  MailPlus,
  Trash2,
  Shield,
  Search,
} from 'lucide-react';
import {
  PROJECT_STATUSES,
  type ActivityEvent,
  type NotificationItem,
  type Organization,
  type OrganizationInvitation,
  type Project,
  type ProjectRequest,
  type ProjectStatus,
  type StoredFileRecord,
  type Task,
  type UserPrivateContact,
  type UserProfile,
  type UserRole,
} from '../../types/domain.ts';
import {
  adminUpdateUserRoleOrStatus,
  createInvitation,
  formatFirestoreDate,
  formatFirestoreDateTime,
  markNotificationRead,
  revokeInvitation,
  updateMyProfile,
  updateOrganization,
} from '../../lib/firestore-service.ts';
import { authFetch } from '../../lib/firebase.ts';
import {
  formatBytes,
  projectHealthColor,
  projectStatusColor,
  roleLabel,
} from '../../lib/utils.ts';
import { useFeedback } from '../ui/ToastAndConfirm.tsx';

// =========================================================================
// Projects List View
// =========================================================================
export function ProjectsListView({
  projects,
  onSelectProject,
}: {
  projects: Project[];
  onSelectProject: (p: Project) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | ProjectStatus>('ALL');
  const [queryStr, setQueryStr] = useState('');

  const filtered = useMemo(() => {
    const q = queryStr.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q) ||
        (p.clientCompany || '').toLowerCase().includes(q)
      );
    });
  }, [projects, statusFilter, queryStr]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">Projects</h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Delivery workspaces converted from approved client briefs.
        </p>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={queryStr}
            onChange={(e) => setQueryStr(e.target.value)}
            placeholder="Search projects by name or client..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:bg-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1 overflow-x-auto">
          {(['ALL', ...PROJECT_STATUSES] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                statusFilter === s
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:bg-[#F1F5F9]'
              }`}
            >
              {s === 'ALL' ? 'All' : s}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-[#0F172A]">No projects found</p>
          <p className="text-xs text-[#64748B] mt-1">
            Approve a project request scope and convert it into a project to start tracking delivery.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectProject(p)}
              className="text-left bg-white border border-[#E2E8F0] hover:border-[#2563EB] rounded-xl p-5 transition-colors flex flex-col justify-between cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={`font-semibold ${projectStatusColor(p.status)}`}>{p.status}</span>
                  <span className={`font-medium ${projectHealthColor(p.health)}`}>{p.health}</span>
                </div>
                <h2 className="font-display text-base font-bold text-[#0F172A] mt-2">{p.name}</h2>
                <p className="text-xs text-[#64748B] mt-1">
                  {p.clientCompany || p.clientName} · PM: {p.managerName}
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-[#F1F5F9]">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-[#64748B]">Progress</span>
                  <span className="font-mono font-bold tabular-nums text-[#0F172A]">
                    {p.progressPercent}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#2563EB]"
                    style={{ width: `${p.progressPercent}%` }}
                  />
                </div>
                <p className="text-[11px] text-[#64748B] mt-2 font-mono tabular-nums">
                  Target: {p.targetDate || 'TBD'} · {p.memberUids.length} team members
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// =========================================================================
// Clients Directory View
// =========================================================================
export function ClientsDirectoryView({
  requests,
  projects,
}: {
  requests: ProjectRequest[];
  projects: Project[];
}) {
  const clients = useMemo(() => {
    const map = new Map<
      string,
      { name: string; email: string; company: string; industry: string; reqCount: number; projCount: number }
    >();
    requests.forEach((r) => {
      const key = r.clientEmail.toLowerCase();
      const existing = map.get(key) || {
        name: r.clientName,
        email: r.clientEmail,
        company: r.companyName,
        industry: r.industry || 'General',
        reqCount: 0,
        projCount: 0,
      };
      existing.reqCount += 1;
      map.set(key, existing);
    });
    projects.forEach((p) => {
      const key = (p.clientEmail || p.clientName).toLowerCase();
      const existing = map.get(key);
      if (existing) existing.projCount += 1;
    });
    return Array.from(map.values());
  }, [requests, projects]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">Clients</h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Client organizations and active stakeholder accounts across briefs and projects.
        </p>
      </div>
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        {clients.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            No client records yet. Clients appear automatically when briefs are submitted.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Primary Contact</th>
                  <th className="px-4 py-3">Industry</th>
                  <th className="px-4 py-3 text-right">Requests</th>
                  <th className="px-4 py-3 text-right">Projects</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {clients.map((c) => (
                  <tr key={c.email}>
                    <td className="px-4 py-3.5 font-medium text-[#0F172A]">{c.company}</td>
                    <td className="px-4 py-3.5">
                      <p className="text-[#0F172A]">{c.name}</p>
                      <p className="text-xs text-[#64748B]">{c.email}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#475569]">{c.industry}</td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-right">{c.reqCount}</td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-right">{c.projCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// =========================================================================
// Team Management & Role Permissions View (Admin Governance)
// =========================================================================
export function TeamManagementView({
  profile,
  users,
  invitations,
  allTasks,
  onRefresh,
}: {
  profile: UserProfile;
  users: UserProfile[];
  invitations: OrganizationInvitation[];
  allTasks: Task[];
  onRefresh: () => Promise<void>;
}) {
  const { toast } = useFeedback();
  const isAdmin = profile.role === 'agency_admin';

  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invTitle, setInvTitle] = useState('');
  const [invRole, setInvRole] = useState<UserRole>('team_member');
  const [sending, setSending] = useState(false);

  const handleRoleChange = async (target: UserProfile, newRole: UserRole) => {
    if (!isAdmin) return;
    try {
      await adminUpdateUserRoleOrStatus({
        targetUser: target,
        actor: profile,
        role: newRole,
        status: target.status,
      });
      await onRefresh();
      toast(`Updated ${target.displayName} to ${roleLabel(newRole)}`, 'success');
    } catch (err) {
      toast('Role update denied', 'error', err instanceof Error ? err.message : 'Admin required.');
    }
  };

  const handleToggleStatus = async (target: UserProfile) => {
    if (!isAdmin || target.uid === profile.uid) return;
    const nextStatus = target.status === 'active' ? 'inactive' : 'active';
    try {
      await adminUpdateUserRoleOrStatus({
        targetUser: target,
        actor: profile,
        role: target.role,
        status: nextStatus,
      });
      await onRefresh();
      toast(`Set ${target.displayName} to ${nextStatus}`, 'info');
    } catch (err) {
      toast('Update denied', 'error', err instanceof Error ? err.message : 'Admin required.');
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !invEmail.trim()) return;
    setSending(true);
    try {
      await createInvitation({
        actor: profile,
        email: invEmail,
        displayName: invName || invEmail.split('@')[0],
        role: invRole,
        title: invTitle || roleLabel(invRole),
      });
      setInvEmail('');
      setInvName('');
      setInvTitle('');
      await onRefresh();
      toast('Invitation recorded in organization directory', 'success');
    } catch (err) {
      toast('Invite failed', 'error', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
          Team Members & RBAC Permissions
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Manage employee roles, workloads, and invitations. All role changes are written to the audit log.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0]">
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              Workspace Directory ({users.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3 text-right">Open Tasks</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {users.map((u) => {
                  const openTasks = allTasks.filter(
                    (t) => t.assigneeUid === u.uid && t.status !== 'Done'
                  ).length;
                  return (
                    <tr key={u.uid}>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#0F172A]">{u.displayName}</p>
                        <p className="text-xs text-[#64748B]">{u.title || roleLabel(u.role)}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        {isAdmin && u.uid !== profile.uid ? (
                          <select
                            value={u.role}
                            onChange={(e) => void handleRoleChange(u, e.target.value as UserRole)}
                            className="px-2.5 py-1 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-md"
                          >
                            <option value="agency_admin">Agency Admin</option>
                            <option value="project_manager">Project Manager</option>
                            <option value="team_member">Team Member</option>
                            <option value="client">Client</option>
                          </select>
                        ) : (
                          <span className="text-xs font-medium text-[#0F172A]">
                            {roleLabel(u.role)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono tabular-nums text-right text-xs">
                        {openTasks}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {isAdmin && u.uid !== profile.uid ? (
                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(u)}
                            className={`text-xs font-semibold cursor-pointer ${
                              u.status === 'active' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                            }`}
                          >
                            {u.status === 'active' ? 'Active' : 'Inactive'}
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-[#16A34A]">{u.status}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Invite Employee Form */}
        <div className="lg:col-span-4 space-y-5">
          {isAdmin && (
            <form
              onSubmit={handleInvite}
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3.5"
            >
              <h3 className="font-display text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
                <MailPlus className="w-4 h-4 text-[#2563EB]" />
                Invite Team Member
              </h3>
              <input
                type="email"
                required
                value={invEmail}
                onChange={(e) => setInvEmail(e.target.value)}
                placeholder="colleague@agency.com"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
              <input
                type="text"
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                placeholder="Full name"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
              <input
                type="text"
                value={invTitle}
                onChange={(e) => setInvTitle(e.target.value)}
                placeholder="Job title (e.g. Frontend Engineer)"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
              <select
                value={invRole}
                onChange={(e) => setInvRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              >
                <option value="project_manager">Project Manager</option>
                <option value="team_member">Team Member</option>
                <option value="agency_admin">Agency Admin</option>
                <option value="client">Client</option>
              </select>
              <button
                type="submit"
                disabled={sending}
                className="w-full py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
              >
                {sending ? 'Sending...' : 'Create Invitation'}
              </button>
            </form>
          )}

          {isAdmin && invitations.length > 0 && (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-[#0F172A]">
                Pending Invitations ({invitations.length})
              </h3>
              <div className="divide-y divide-[#F1F5F9]">
                {invitations.map((inv) => (
                  <div key={inv.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[#0F172A] truncate">{inv.email}</p>
                      <p className="text-[#64748B]">
                        {roleLabel(inv.role)} · {inv.status}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await revokeInvitation(inv.id);
                        await onRefresh();
                        toast('Invitation revoked', 'info');
                      }}
                      className="text-[#94A3B8] hover:text-[#DC2626] p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// Files Vault, Notifications, Activity Logs, Reports & Settings Views
// =========================================================================
export function FilesVaultView({ files }: { files: StoredFileRecord[] }) {
  const { toast } = useFeedback();

  const handleDownload = async (storageKey: string) => {
    try {
      const res = await authFetch('/api/files/sign-download', {
        method: 'POST',
        body: JSON.stringify({ storageKey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate download link');
      const a = document.createElement('a');
      a.href = data.url;
      a.download = '';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      toast('Download failed', 'error', err instanceof Error ? err.message : 'Try again.');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
          Private Document Vault
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          All downloads are served via short-lived HMAC-signed URLs verified against your session.
        </p>
      </div>
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        {files.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">No files uploaded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="px-4 py-3">File Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Visibility</th>
                  <th className="px-4 py-3 text-right">Size</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {files.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-3.5 font-medium text-[#0F172A]">
                      {f.fileName}
                      <span className="block text-xs text-[#64748B] font-normal">
                        Uploaded by {f.uploadedByName} · {formatFirestoreDate(f.createdAt)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#475569]">{f.category}</td>
                    <td className="px-4 py-3.5 text-xs text-[#475569]">
                      {f.clientVisible ? 'Client Visible' : 'Internal Only'}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-right tabular-nums">
                      {formatBytes(f.sizeBytes)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDownload(f.storageKey)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function NotificationsView({
  notifications,
  onRefresh,
}: {
  notifications: NotificationItem[];
  onRefresh: () => Promise<void>;
}) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
          Notification Center
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Persistent alerts for briefs, clarifications, scope approvals, assignments, and updates.
        </p>
      </div>
      <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#F1F5F9]">
        {notifications.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">You are all caught up.</div>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex items-start justify-between gap-4 ${
                n.read ? 'bg-white' : 'bg-[#EFF6FF]/40'
              }`}
            >
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">{n.title}</p>
                <p className="text-xs text-[#475569] mt-0.5">{n.message}</p>
                <p className="text-[11px] text-[#64748B] mt-1">
                  {formatFirestoreDateTime(n.createdAt)}
                </p>
              </div>
              {!n.read && (
                <button
                  type="button"
                  onClick={async () => {
                    await markNotificationRead(n.id);
                    await onRefresh();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#2563EB] bg-white border border-[#BFDBFE] rounded-md shrink-0 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Mark read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function ActivityLogsView({ activities }: { activities: ActivityEvent[] }) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
          Activity & Audit Logs
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Immutable security and delivery log protected by backend rules from edits or deletion.
        </p>
      </div>
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        {activities.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">No audit events recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {activities.map((ev) => (
                  <tr key={ev.id}>
                    <td className="px-4 py-3 font-mono text-xs text-[#64748B] whitespace-nowrap">
                      {formatFirestoreDateTime(ev.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span className="font-medium text-[#0F172A]">{ev.actorName}</span>
                      <span className="text-[#64748B] block">{ev.actorRole}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#2563EB] whitespace-nowrap">
                      {ev.eventType}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#334155]">{ev.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function ReportsView({
  projects,
  allTasks,
  users,
}: {
  projects: Project[];
  allTasks: Task[];
  users: UserProfile[];
}) {
  const taskByStatus = useMemo(
    () =>
      ['Backlog', 'To Do', 'In Progress', 'In Review', 'Done'].map((status) => ({
        status,
        count: allTasks.filter((t) => t.status === status).length,
      })),
    [allTasks]
  );

  const workloadData = useMemo(() => {
    return users
      .filter((u) => u.role !== 'client')
      .map((u) => ({
        name: u.displayName.split(' ')[0],
        open: allTasks.filter((t) => t.assigneeUid === u.uid && t.status !== 'Done').length,
        done: allTasks.filter((t) => t.assigneeUid === u.uid && t.status === 'Done').length,
      }));
  }, [users, allTasks]);

  const avgProgress =
    projects.length > 0
      ? Math.round(projects.reduce((acc, p) => acc + p.progressPercent, 0) / projects.length)
      : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
          Delivery Analytics & Reports
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Portfolio velocity and workload distribution computed from live project records.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Average Project Progress</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#0F172A] mt-1">
            {avgProgress}%
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Task Completion Rate</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#16A34A] mt-1">
            {allTasks.length > 0
              ? `${Math.round((allTasks.filter((t) => t.status === 'Done').length / allTasks.length) * 100)}%`
              : '0%'}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Blocked Tasks</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#DC2626] mt-1">
            {allTasks.filter((t) => t.isBlocked).length}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <h2 className="font-display text-sm font-bold text-[#0F172A] mb-4">
            Tasks by Kanban Stage
          </h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={taskByStatus} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <XAxis dataKey="status" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <h2 className="font-display text-sm font-bold text-[#0F172A] mb-4">
            Team Workload (Open vs Done)
          </h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={workloadData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="open" name="Open" fill="#0EA5E9" radius={[4, 4, 0, 0]} maxBarSize={32} />
                <Bar dataKey="done" name="Completed" fill="#16A34A" radius={[4, 4, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

export function WorkspaceSettingsView({
  profile,
  privateContact,
  organization,
  onRefreshProfile,
  onRefreshOrg,
}: {
  profile: UserProfile;
  privateContact: UserPrivateContact | null;
  organization: Organization | null;
  onRefreshProfile: () => Promise<void>;
  onRefreshOrg: () => Promise<void>;
}) {
  const { toast } = useFeedback();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [title, setTitle] = useState(profile.title || '');
  const [phone, setPhone] = useState(privateContact?.phone || '');
  const [companyName, setCompanyName] = useState(privateContact?.companyName || '');

  const [orgName, setOrgName] = useState(organization?.name || 'VIRELEO Digital Agency');
  const [orgEmail, setOrgEmail] = useState(organization?.primaryEmail || '');
  const [orgCurrency, setOrgCurrency] = useState(organization?.defaultCurrency || 'USD');
  const [requireHuman, setRequireHuman] = useState(organization?.requireHumanApproval ?? true);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateMyProfile(profile.uid, {
        displayName,
        title,
        phone,
        companyName,
        email: privateContact?.email || '',
      });
      await onRefreshProfile();
      toast('Profile updated', 'success');
    } catch (err) {
      toast('Update failed', 'error', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organization || profile.role !== 'agency_admin') return;
    try {
      await updateOrganization(organization.id, {
        name: orgName,
        primaryEmail: orgEmail,
        defaultCurrency: orgCurrency,
        requireHumanApproval: requireHuman,
      });
      await onRefreshOrg();
      toast('Workspace settings saved', 'success');
    } catch (err) {
      toast('Update failed', 'error', err instanceof Error ? err.message : 'Try again.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">Settings</h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Manage your profile details and agency workspace governance.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4"
        >
          <h2 className="font-display text-base font-bold text-[#0F172A]">Your Profile</h2>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">Display Name</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">Role Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Phone (Private)</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Organization</label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>
          <p className="text-xs text-[#64748B]">
            Assigned RBAC Role: <strong className="text-[#0F172A]">{roleLabel(profile.role)}</strong>
          </p>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
          >
            Save Profile
          </button>
        </form>

        {profile.role === 'agency_admin' && (
          <form
            onSubmit={handleSaveOrg}
            className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#2563EB]" />
              Agency Workspace Governance
            </h2>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Agency Name</label>
              <input
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Operations Email</label>
                <input
                  type="email"
                  value={orgEmail}
                  onChange={(e) => setOrgEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Default Currency</label>
                <input
                  type="text"
                  value={orgCurrency}
                  onChange={(e) => setOrgCurrency(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={requireHuman}
                onChange={(e) => setRequireHuman(e.target.checked)}
              />
              Mandate human Project Manager approval on every AI-generated scope
            </label>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg cursor-pointer"
            >
              Update Workspace Settings
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
