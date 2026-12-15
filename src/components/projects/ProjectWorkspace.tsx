import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Download,
  FileUp,
  Lock,
  Megaphone,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import {
  PROJECT_STATUSES,
  type ActivityEvent,
  type CommentItem,
  type FileCategory,
  type Milestone,
  type Project,
  type ProjectHealth,
  type ProjectStatus,
  type ProjectUpdate,
  type StoredFileRecord,
  type Task,
  type UserProfile,
} from '../../types/domain.ts';
import {
  createComment,
  createFileRecord,
  createMilestone,
  deleteMilestone,
  formatFirestoreDateTime,
  listComments,
  listFiles,
  listMilestones,
  listProjectUpdates,
  listTasks,
  publishProjectUpdate,
  updateMilestone,
  updateProjectDetails,
} from '../../lib/firestore-service.ts';
import { authFetch } from '../../lib/firebase.ts';
import {
  formatBytes,
  isOverdue,
  milestoneStatusColor,
  projectHealthColor,
  projectStatusColor,
} from '../../lib/utils.ts';
import { KanbanBoard } from './KanbanBoard.tsx';
import { useFeedback } from '../ui/ToastAndConfirm.tsx';

interface ProjectWorkspaceProps {
  project: Project;
  profile: UserProfile;
  allUsers: UserProfile[];
  activities: ActivityEvent[];
  onBack: () => void;
  onRefreshProjects: () => Promise<void>;
}

const TABS = [
  'Overview',
  'Milestones',
  'Tasks',
  'Team',
  'Files',
  'Comments',
  'Activity',
  'Settings',
] as const;

export function ProjectWorkspace({
  project: initialProject,
  profile,
  allUsers,
  activities,
  onBack,
  onRefreshProjects,
}: ProjectWorkspaceProps) {
  const { toast, confirm } = useFeedback();

  const [project, setProject] = useState<Project>(initialProject);
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>('Overview');
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [updates, setUpdates] = useState<ProjectUpdate[]>([]);
  const [files, setFiles] = useState<StoredFileRecord[]>([]);

  // Publish update form
  const [updTitle, setUpdTitle] = useState('');
  const [updSummary, setUpdSummary] = useState('');
  const [publishing, setPublishing] = useState(false);

  // Milestone form
  const [msTitle, setMsTitle] = useState('');
  const [msDesc, setMsDesc] = useState('');
  const [msTarget, setMsTarget] = useState('');
  const [msClientVisible, setMsClientVisible] = useState(true);

  // Comment form
  const [commentBody, setCommentBody] = useState('');
  const [commentVis, setCommentVis] = useState<'internal' | 'client'>('internal');

  // File upload state
  const [fileCategory, setFileCategory] = useState<FileCategory>('evidence');
  const [fileClientVisible, setFileClientVisible] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Settings form
  const [editName, setEditName] = useState(initialProject.name);
  const [editStatus, setEditStatus] = useState<ProjectStatus>(initialProject.status);
  const [editHealth, setEditHealth] = useState<ProjectHealth>(initialProject.health);
  const [editTargetDate, setEditTargetDate] = useState(initialProject.targetDate || '');

  const canManage = profile.role === 'agency_admin' || profile.role === 'project_manager';

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [ms, ts, cmts, upds, fls] = await Promise.all([
        listMilestones(initialProject.id, false),
        listTasks(initialProject.id, false),
        listComments(initialProject.id, false),
        listProjectUpdates(initialProject.id),
        listFiles(profile.role, profile.uid, { projectId: initialProject.id }),
      ]);
      setMilestones(ms);
      setTasks(ts);
      setComments(cmts);
      setUpdates(upds);
      setFiles(fls);
      const done = ts.filter((t) => t.status === 'Done').length;
      const pct = ts.length > 0 ? Math.round((done / ts.length) * 100) : initialProject.progressPercent;
      setProject((prev) => ({ ...prev, progressPercent: pct }));
    } catch (err) {
      console.error('Failed to load project workspace data:', err);
    }
  }, [initialProject.id, initialProject.progressPercent, profile.role, profile.uid]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  const assignableMembers = allUsers.filter(
    (u) => u.status === 'active' && u.role !== 'client'
  );

  const projectActivities = activities.filter(
    (a) => a.entityId === project.id || tasks.some((t) => t.id === a.entityId)
  );

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !updTitle.trim() || !updSummary.trim()) return;
    setPublishing(true);
    try {
      await publishProjectUpdate({
        project,
        actor: profile,
        title: updTitle,
        summary: updSummary,
        progressPercent: project.progressPercent,
      });
      setUpdTitle('');
      setUpdSummary('');
      await loadWorkspaceData();
      toast('Client-visible progress update published', 'success');
    } catch (err) {
      toast('Could not publish update', 'error', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setPublishing(false);
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !msTitle.trim()) return;
    try {
      await createMilestone(project.id, {
        title: msTitle,
        description: msDesc,
        targetDate: msTarget,
        clientVisible: msClientVisible,
        orderIndex: milestones.length,
      });
      setMsTitle('');
      setMsDesc('');
      setMsTarget('');
      await loadWorkspaceData();
      toast('Milestone created', 'success');
    } catch (err) {
      toast('Failed to add milestone', 'error', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const handleToggleMilestoneStatus = async (ms: Milestone) => {
    if (!canManage) return;
    const nextStatus =
      ms.status === 'Planned'
        ? 'In Progress'
        : ms.status === 'In Progress'
          ? 'Completed'
          : 'Planned';
    const nextPct = nextStatus === 'Completed' ? 100 : nextStatus === 'In Progress' ? 50 : 0;
    try {
      await updateMilestone(
        project.id,
        ms.id,
        { status: nextStatus, progressPercent: nextPct, title: ms.title },
        profile,
        project.clientUid
      );
      await loadWorkspaceData();
      toast(`Milestone marked ${nextStatus}`, 'success');
    } catch (err) {
      toast('Update failed', 'error', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const handleDeleteMilestone = async (ms: Milestone) => {
    if (!canManage) return;
    const ok = await confirm({
      title: 'Delete Milestone?',
      description: `Remove "${ms.title}" from this project? Associated tasks remain on the board.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    await deleteMilestone(project.id, ms.id);
    await loadWorkspaceData();
    toast('Milestone removed', 'info');
  };

  const handleToggleTeamMember = async (memberUid: string) => {
    if (!canManage) return;
    const exists = project.memberUids.includes(memberUid);
    const next = exists
      ? project.memberUids.filter((id) => id !== memberUid)
      : [...project.memberUids, memberUid];
    try {
      await updateProjectDetails(project.id, profile, { memberUids: next });
      setProject((p) => ({ ...p, memberUids: next }));
      await onRefreshProjects();
      toast('Project team updated', 'success');
    } catch (err) {
      toast('Failed to update team', 'error', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    try {
      await createComment({
        projectId: project.id,
        actor: profile,
        body: commentBody,
        visibility: commentVis,
      });
      setCommentBody('');
      await loadWorkspaceData();
      toast(
        commentVis === 'client' ? 'Posted message to Client Portal' : 'Saved internal comment',
        'success'
      );
    } catch (err) {
      toast('Failed to post comment', 'error', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const handleUploadProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploadingFile(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.readAsDataURL(file);
      });
      const res = await authFetch('/api/files/upload', {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          base64Data,
        }),
      });
      const uploaded = await res.json();
      if (!res.ok) throw new Error(uploaded.error || 'Upload rejected');

      await createFileRecord({
        actor: profile,
        projectId: project.id,
        clientUid: project.clientUid || '',
        fileName: uploaded.fileName,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        category: fileCategory,
        storageKey: uploaded.storageKey,
        clientVisible: fileClientVisible,
      });
      await loadWorkspaceData();
      toast(`Uploaded ${uploaded.fileName}`, 'success');
    } catch (err) {
      toast('Upload failed', 'error', err instanceof Error ? err.message : 'Check file type/size.');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleDownloadFile = async (storageKey: string) => {
    try {
      const res = await authFetch('/api/files/sign-download', {
        method: 'POST',
        body: JSON.stringify({ storageKey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Download failed');
      const a = document.createElement('a');
      a.href = data.url;
      a.download = '';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      toast('Download error', 'error', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    try {
      await updateProjectDetails(project.id, profile, {
        name: editName.trim(),
        status: editStatus,
        health: editHealth,
        targetDate: editTargetDate,
      });
      setProject((p) => ({
        ...p,
        name: editName.trim(),
        status: editStatus,
        health: editHealth,
        targetDate: editTargetDate,
      }));
      await onRefreshProjects();
      toast('Project settings saved', 'success');
    } catch (err) {
      toast('Update failed', 'error', err instanceof Error ? err.message : 'Try again.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#0F172A] mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Projects
          </button>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <span className="font-mono text-[#2563EB] font-semibold">
              {project.referenceCode || project.id}
            </span>
            <span className="text-[#CBD5E1]">·</span>
            <span className={`font-semibold ${projectStatusColor(project.status)}`}>
              {project.status}
            </span>
            <span className="text-[#CBD5E1]">·</span>
            <span className={`font-semibold ${projectHealthColor(project.health)}`}>
              {project.health}
            </span>
            <span className="text-[#CBD5E1]">·</span>
            <span className="text-[#64748B]">
              Client: {project.clientCompany || project.clientName}
            </span>
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight mt-1">
            {project.name}
          </h1>
        </div>

        {/* Live Progress Indicator */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl px-4 py-3 min-w-[220px]">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-[#64748B]">Task Completion</span>
            <span className="font-mono font-bold tabular-nums text-[#0F172A]">
              {project.progressPercent}%
            </span>
          </div>
          <div className="w-full h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#2563EB] transition-all duration-300"
              style={{ width: `${project.progressPercent}%` }}
            />
          </div>
          <p className="text-[11px] text-[#64748B] mt-1.5 font-mono tabular-nums">
            {tasks.filter((t) => t.status === 'Done').length}/{tasks.length} tasks done · Target{' '}
            {project.targetDate || 'TBD'}
          </p>
        </div>
      </div>

      {/* 8 Project Tabs */}
      <div className="flex items-center gap-1 border-b border-[#E2E8F0] overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setActiveTab(t)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === t
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {t}
            {t === 'Tasks' ? ` (${tasks.length})` : t === 'Milestones' ? ` (${milestones.length})` : ''}
          </button>
        ))}
      </div>

      {/* TAB: Overview */}
      {activeTab === 'Overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  Approved Scope (Version {project.approvedScopeVersion || 1})
                </h2>
                <span className="text-xs text-[#64748B]">PM: {project.managerName}</span>
              </div>
              <p className="text-sm text-[#334155] leading-relaxed">
                {project.approvedScopeSummary || project.description}
              </p>
              {project.approvedRequirements && project.approvedRequirements.length > 0 && (
                <div className="pt-4 border-t border-[#E2E8F0] divide-y divide-[#F1F5F9]">
                  {project.approvedRequirements.map((req, idx) => (
                    <div key={idx} className="py-2.5 flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-[#0F172A]">{req.title}</p>
                        <p className="text-xs text-[#64748B] mt-0.5">{req.description}</p>
                      </div>
                      <span className="text-xs font-mono text-[#2563EB] shrink-0">
                        {req.priority}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Published Client Progress Updates History */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                Published Client Progress Updates ({updates.length})
              </h2>
              {updates.length === 0 ? (
                <p className="text-sm text-[#64748B]">
                  No client updates published yet. Managers can publish milestone updates on the right.
                </p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {updates.map((u) => (
                    <div key={u.id} className="py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#0F172A]">{u.title}</p>
                        <span className="font-mono text-xs text-[#2563EB] tabular-nums">
                          {u.progressPercent}%
                        </span>
                      </div>
                      <p className="text-sm text-[#475569] mt-1 leading-relaxed">{u.summary}</p>
                      <p className="text-xs text-[#64748B] mt-1.5">
                        Published by {u.publishedByName} · {formatFirestoreDateTime(u.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            {canManage && (
              <form
                onSubmit={handlePublishUpdate}
                className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3.5"
              >
                <div className="flex items-center gap-2 text-[#0F172A]">
                  <Megaphone className="w-4 h-4 text-[#2563EB]" />
                  <h3 className="font-display text-sm font-bold">
                    Publish Client-Visible Update
                  </h3>
                </div>
                <p className="text-xs text-[#64748B]">
                  Publishes a formal progress report to {project.clientName}’s Client Portal and triggers a client notification.
                </p>
                <input
                  type="text"
                  required
                  value={updTitle}
                  onChange={(e) => setUpdTitle(e.target.value)}
                  placeholder="e.g. Week 2 Sprint Complete — Booking Engine Live"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
                <textarea
                  rows={3}
                  required
                  value={updSummary}
                  onChange={(e) => setUpdSummary(e.target.value)}
                  placeholder="Summarize completed deliverables, next milestone focus, and any items awaiting client feedback..."
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
                <button
                  type="submit"
                  disabled={publishing}
                  className="w-full py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {publishing
                    ? 'Publishing...'
                    : `Publish Update (${project.progressPercent}% Progress)`}
                </button>
              </form>
            )}

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3 text-sm">
              <h3 className="font-display text-sm font-bold text-[#0F172A]">Delivery Metadata</h3>
              <div className="space-y-2 text-xs text-[#475569]">
                <p>
                  <strong>Start Date:</strong>{' '}
                  <span className="font-mono">{project.startDate || '—'}</span>
                </p>
                <p>
                  <strong>Target Delivery:</strong>{' '}
                  <span className="font-mono">{project.targetDate || '—'}</span>
                </p>
                <p>
                  <strong>Assigned Team Size:</strong>{' '}
                  <span className="font-mono tabular-nums">{project.memberUids.length} members</span>
                </p>
                <p>
                  <strong>Blocked Tasks:</strong>{' '}
                  <span className="font-mono tabular-nums text-[#DC2626]">
                    {tasks.filter((t) => t.isBlocked).length}
                  </span>
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: Milestones */}
      {activeTab === 'Milestones' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-3">
            {milestones.length === 0 ? (
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-center text-sm text-[#64748B]">
                No milestones created yet.
              </div>
            ) : (
              milestones.map((ms, idx) => {
                const msTasks = tasks.filter((t) => t.milestoneId === ms.id);
                const late = isOverdue(ms.targetDate, ms.status);
                return (
                  <div
                    key={ms.id}
                    className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-[#64748B]">
                          <span className="font-mono">0{idx + 1}.</span>
                          <span className={`font-semibold ${milestoneStatusColor(ms.status)}`}>
                            {ms.status}
                          </span>
                          <span>·</span>
                          <span>{ms.clientVisible ? 'Client Visible' : 'Internal Only'}</span>
                        </div>
                        <h3 className="font-display text-base font-bold text-[#0F172A] mt-1">
                          {ms.title}
                        </h3>
                        {ms.description && (
                          <p className="text-xs text-[#475569] mt-1">{ms.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleToggleMilestoneStatus(ms)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Advance Status
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteMilestone(ms)}
                              className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
                              aria-label="Delete milestone"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-xs">
                      <div className="flex-1 h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#2563EB] transition-all"
                          style={{ width: `${ms.progressPercent}%` }}
                        />
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-[#0F172A]">
                        {ms.progressPercent}%
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                          late ? 'text-[#DC2626] font-semibold' : 'text-[#64748B]'
                        }`}
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        {ms.targetDate || 'No date'}
                      </span>
                      <span className="text-[#64748B] font-mono tabular-nums">
                        {msTasks.length} tasks
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {canManage && (
            <form
              onSubmit={handleAddMilestone}
              className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3.5 h-fit"
            >
              <h3 className="font-display text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#2563EB]" />
                Add Project Milestone
              </h3>
              <input
                type="text"
                required
                value={msTitle}
                onChange={(e) => setMsTitle(e.target.value)}
                placeholder="Milestone title"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
              <textarea
                rows={3}
                value={msDesc}
                onChange={(e) => setMsDesc(e.target.value)}
                placeholder="Deliverables and exit criteria..."
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
              <input
                type="date"
                value={msTarget}
                onChange={(e) => setMsTarget(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
              <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={msClientVisible}
                  onChange={(e) => setMsClientVisible(e.target.checked)}
                />
                Visible in Client Portal
              </label>
              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
              >
                Create Milestone
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB: Tasks (Kanban Board) */}
      {activeTab === 'Tasks' && (
        <KanbanBoard
          project={project}
          tasks={tasks}
          milestones={milestones}
          profile={profile}
          assignableMembers={assignableMembers}
          onTasksChanged={async () => {
            await loadWorkspaceData();
            await onRefreshProjects();
          }}
        />
      )}

      {/* TAB: Team */}
      {activeTab === 'Team' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Authorized Project Team
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Only assigned agency staff can access this project’s Kanban board and internal comments.
            </p>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {assignableMembers.map((member) => {
              const assigned = project.memberUids.includes(member.uid);
              const memberTaskCount = tasks.filter((t) => t.assigneeUid === member.uid).length;
              return (
                <div
                  key={member.uid}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-sm font-medium text-[#0F172A]">{member.displayName}</p>
                    <p className="text-xs text-[#64748B]">
                      {member.title || member.role.replace('_', ' ')} · {memberTaskCount} assigned tasks
                    </p>
                  </div>
                  {canManage ? (
                    <button
                      type="button"
                      onClick={() => void handleToggleTeamMember(member.uid)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        assigned
                          ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#2563EB]'
                          : 'bg-white border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {assigned ? 'Assigned to Project' : 'Assign Member'}
                    </button>
                  ) : (
                    <span className="text-xs text-[#64748B]">
                      {assigned ? 'Project Member' : 'Not Assigned'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: Files */}
      {activeTab === 'Files' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0]">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                Private Project Files ({files.length})
              </h2>
            </div>
            {files.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#64748B]">
                No files uploaded to this project yet.
              </div>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {files.map((f) => (
                  <div key={f.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0F172A] truncate">{f.fileName}</p>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {f.category} · {formatBytes(f.sizeBytes)} ·{' '}
                        {f.clientVisible ? 'Shared with Client' : 'Internal Only'} · by{' '}
                        {f.uploadedByName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDownloadFile(f.storageKey)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Signed Download
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4 h-fit">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Upload Evidence or Deliverable
            </h3>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Category</label>
              <select
                value={fileCategory}
                onChange={(e) => setFileCategory(e.target.value as FileCategory)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              >
                <option value="design">Design File</option>
                <option value="evidence">Development Evidence</option>
                <option value="task_attachment">Task Attachment</option>
                <option value="deliverable">Final Deliverable</option>
                <option value="reference">Reference Document</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={fileClientVisible}
                onChange={(e) => setFileClientVisible(e.target.checked)}
              />
              Make visible in Client Portal
            </label>
            <label className="block border-2 border-dashed border-[#CBD5E1] hover:border-[#2563EB] rounded-lg p-5 text-center cursor-pointer bg-[#F8FAFC]">
              <FileUp className="w-6 h-6 text-[#2563EB] mx-auto" />
              <span className="block text-xs font-semibold text-[#0F172A] mt-2">
                {uploadingFile ? 'Uploading securely...' : 'Select PDF, DOCX, PNG, or JPG'}
              </span>
              <input
                type="file"
                accept=".pdf,.docx,.png,.jpg,.jpeg"
                disabled={uploadingFile}
                onChange={handleUploadProjectFile}
                className="hidden"
              />
            </label>
          </div>
        </div>
      )}

      {/* TAB: Comments */}
      {activeTab === 'Comments' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                Project Discussion & Client Messages
              </h2>
              <p className="text-xs text-[#64748B]">
                Internal comments are hidden from clients by database rules.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setCommentVis('internal')}
                className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                  commentVis === 'internal'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B]'
                }`}
              >
                Internal Agency
              </button>
              <button
                type="button"
                onClick={() => setCommentVis('client')}
                className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                  commentVis === 'client'
                    ? 'bg-white text-[#2563EB] shadow-xs'
                    : 'text-[#64748B]'
                }`}
              >
                Client-Visible
              </button>
            </div>
          </div>

          <form onSubmit={handlePostComment} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder={
                commentVis === 'internal'
                  ? 'Write an internal team note (hidden from client)...'
                  : 'Write a message visible in the Client Portal...'
              }
              className="flex-1 px-3.5 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
            <button
              type="submit"
              disabled={!commentBody.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Post {commentVis === 'internal' ? 'Internal' : 'to Client'}
            </button>
          </form>

          <div className="divide-y divide-[#F1F5F9] border-t border-[#E2E8F0]">
            {comments.length === 0 ? (
              <p className="py-6 text-sm text-[#64748B] text-center">No comments posted yet.</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="py-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0F172A]">
                      {c.authorName}{' '}
                      <span className="font-normal text-[#64748B]">
                        ({c.authorRole.replace('_', ' ')})
                      </span>
                    </span>
                    <span className="flex items-center gap-2 text-[#64748B]">
                      {c.visibility === 'internal' ? (
                        <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
                          <Lock className="w-3 h-3" />
                          Internal
                        </span>
                      ) : (
                        <span className="text-[#2563EB] font-medium">Client-Visible</span>
                      )}
                      <span>·</span>
                      <span>{formatFirestoreDateTime(c.createdAt)}</span>
                    </span>
                  </div>
                  <p className="text-sm text-[#334155] mt-1.5 leading-relaxed">{c.body}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB: Activity */}
      {activeTab === 'Activity' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6">
          <h2 className="font-display text-base font-bold text-[#0F172A] mb-4">
            Project Audit & Activity Timeline
          </h2>
          {projectActivities.length === 0 ? (
            <p className="text-sm text-[#64748B]">No recent audit events logged for this project.</p>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {projectActivities.map((ev) => (
                <div key={ev.id} className="py-3 text-sm">
                  <p className="text-[#0F172A] font-medium">{ev.summary}</p>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {ev.actorName} ({ev.actorRole}) · {formatFirestoreDateTime(ev.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: Settings */}
      {activeTab === 'Settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white border border-[#E2E8F0] rounded-xl p-6 max-w-xl space-y-4"
        >
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            Project Lifecycle & Settings
          </h2>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">Project Name</label>
            <input
              type="text"
              disabled={!canManage}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg disabled:bg-[#F8FAFC]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Status</label>
              <select
                disabled={!canManage}
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as ProjectStatus)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg disabled:bg-[#F8FAFC]"
              >
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Health</label>
              <select
                disabled={!canManage}
                value={editHealth}
                onChange={(e) => setEditHealth(e.target.value as ProjectHealth)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg disabled:bg-[#F8FAFC]"
              >
                <option value="On Track">On Track</option>
                <option value="At Risk">At Risk</option>
                <option value="Delayed">Delayed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Target Date</label>
              <input
                type="date"
                disabled={!canManage}
                value={editTargetDate}
                onChange={(e) => setEditTargetDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg disabled:bg-[#F8FAFC]"
              />
            </div>
          </div>
          {canManage && (
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
            >
              Save Project Settings
            </button>
          )}
        </form>
      )}
    </div>
  );
}
