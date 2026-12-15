import React, { useEffect, useState, useCallback } from 'react';
import {
  Bell,
  CheckCircle2,
  Download,
  FileText,
  FolderKanban,
  LogOut,
  MessageSquare,
  Plus,
  Send,
  User as UserIcon,
  ArrowLeft,
} from 'lucide-react';
import type {
  ClarificationItem,
  CommentItem,
  Milestone,
  NotificationItem,
  Project,
  ProjectRequest,
  ProjectUpdate,
  StoredFileRecord,
  UserPrivateContact,
  UserProfile,
} from '../../types/domain.ts';
import {
  answerClarificationQuestion,
  createComment,
  formatFirestoreDate,
  formatFirestoreDateTime,
  listClarifications,
  listComments,
  listFiles,
  listMilestones,
  listMyNotifications,
  listProjectRequests,
  listProjects,
  listProjectUpdates,
  markNotificationRead,
  updateMyProfile,
} from '../../lib/firestore-service.ts';
import { authFetch } from '../../lib/firebase.ts';
import {
  formatBytes,
  milestoneStatusColor,
  projectStatusColor,
  requestStatusColor,
} from '../../lib/utils.ts';
import { useFeedback } from '../ui/ToastAndConfirm.tsx';

interface ClientPortalProps {
  profile: UserProfile;
  privateContact: UserPrivateContact | null;
  onStartProject: () => void;
  onSignOut: () => void;
  onRefreshProfile: () => Promise<void>;
  onReturnToAgency?: () => void;
}

export function ClientPortal({
  profile,
  privateContact,
  onStartProject,
  onSignOut,
  onRefreshProfile,
  onReturnToAgency,
}: ClientPortalProps) {
  const { toast } = useFeedback();

  const [tab, setTab] = useState<'projects' | 'requests' | 'documents' | 'notifications' | 'profile'>(
    'projects'
  );
  const [requests, setRequests] = useState<ProjectRequest[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [files, setFiles] = useState<StoredFileRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [clarificationsByReq, setClarificationsByReq] = useState<
    Record<string, ClarificationItem[]>
  >({});
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  // Selected project detail
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [projMilestones, setProjMilestones] = useState<Milestone[]>([]);
  const [projUpdates, setProjUpdates] = useState<ProjectUpdate[]>([]);
  const [projMessages, setProjMessages] = useState<CommentItem[]>([]);
  const [msgText, setMsgText] = useState('');

  // Profile editor
  const [editName, setEditName] = useState(profile.displayName);
  const [editPhone, setEditPhone] = useState(privateContact?.phone || '');
  const [editCompany, setEditCompany] = useState(privateContact?.companyName || '');

  const loadPortalData = useCallback(async () => {
    try {
      const email = privateContact?.email || '';
      const [reqs, projs, fls, ntfs] = await Promise.all([
        listProjectRequests('client', profile.uid, email),
        listProjects('client', profile.uid, email),
        listFiles('client', profile.uid),
        listMyNotifications(profile.uid),
      ]);
      setRequests(reqs);
      setProjects(projs);
      setFiles(fls);
      setNotifications(ntfs);

      const clrEntries: Record<string, ClarificationItem[]> = {};
      await Promise.all(
        reqs.map(async (r) => {
          clrEntries[r.id] = await listClarifications(r.id);
        })
      );
      setClarificationsByReq(clrEntries);
    } catch (err) {
      console.error('Client portal load error:', err);
    }
  }, [profile.uid, privateContact?.email]);

  useEffect(() => {
    void loadPortalData();
  }, [loadPortalData]);

  const openProjectDetail = async (proj: Project) => {
    setSelectedProject(proj);
    try {
      const [ms, upds, msgs] = await Promise.all([
        listMilestones(proj.id, true), // strictly clientVisible == true
        listProjectUpdates(proj.id),
        listComments(proj.id, true), // strictly visibility == 'client'
      ]);
      setProjMilestones(ms);
      setProjUpdates(upds);
      setProjMessages(msgs);
    } catch (err) {
      toast('Could not load project details', 'error', err instanceof Error ? err.message : '');
    }
  };

  const handleAnswerClarification = async (requestId: string, clarificationId: string) => {
    const answer = (answerDrafts[clarificationId] || '').trim();
    if (!answer) return;
    try {
      await answerClarificationQuestion({
        requestId,
        clarificationId,
        actor: profile,
        answer,
      });
      setAnswerDrafts((prev) => ({ ...prev, [clarificationId]: '' }));
      await loadPortalData();
      toast('Response submitted to your Project Manager', 'success');
    } catch (err) {
      toast('Could not submit answer', 'error', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !msgText.trim()) return;
    try {
      await createComment({
        projectId: selectedProject.id,
        actor: { ...profile, role: 'client' },
        body: msgText,
        visibility: 'client',
      });
      setMsgText('');
      const msgs = await listComments(selectedProject.id, true);
      setProjMessages(msgs);
      toast('Message sent to agency team', 'success');
    } catch (err) {
      toast('Message failed', 'error', err instanceof Error ? err.message : 'Try again.');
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
      toast('Download failed', 'error', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Top Header */}
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display font-bold text-[#0F172A] text-base whitespace-nowrap">
              BRIEFORA AI
            </span>
            <span className="text-[#CBD5E1]">/</span>
            <span className="text-sm font-medium text-[#2563EB] truncate">Client Portal</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {onReturnToAgency && (
              <button
                type="button"
                onClick={onReturnToAgency}
                className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg whitespace-nowrap cursor-pointer"
              >
                Switch to Agency View
              </button>
            )}
            <button
              type="button"
              onClick={onStartProject}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Request
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="p-2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Portal Navigation */}
        <aside className="lg:col-span-3 space-y-1">
          {[
            { id: 'projects', label: 'My Projects', icon: FolderKanban, count: projects.length },
            { id: 'requests', label: 'My Requests & Q&A', icon: FileText, count: requests.length },
            { id: 'documents', label: 'Shared Documents', icon: Download, count: files.length },
            { id: 'notifications', label: 'Notifications', icon: Bell, count: unreadCount },
            { id: 'profile', label: 'Profile', icon: UserIcon, count: 0 },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id as typeof tab);
                  setSelectedProject(null);
                }}
                className={`w-full px-3.5 py-2.5 rounded-lg flex items-center justify-between text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-white border border-[#E2E8F0] text-[#2563EB]'
                    : 'text-[#475569] hover:text-[#0F172A] hover:bg-white/60'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.count > 0 && (
                  <span className="font-mono text-xs tabular-nums text-[#64748B]">{item.count}</span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Main Content */}
        <main className="lg:col-span-9 space-y-6">
          {/* Selected Project Detail View (Strictly Published & Client-Visible Data Only) */}
          {tab === 'projects' && selectedProject && (
            <div className="space-y-6">
              <button
                type="button"
                onClick={() => setSelectedProject(null)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to My Projects
              </button>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono text-[#2563EB]">{selectedProject.referenceCode}</p>
                    <h1 className="font-display text-2xl font-bold text-[#0F172A] mt-0.5">
                      {selectedProject.name}
                    </h1>
                    <p className="text-xs text-[#64748B] mt-1">
                      Project Manager: {selectedProject.managerName} · Target Delivery:{' '}
                      {selectedProject.targetDate || 'TBD'}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className={`text-xs font-semibold ${projectStatusColor(selectedProject.status)}`}>
                      {selectedProject.status}
                    </span>
                    <p className="font-mono text-xl font-bold tabular-nums text-[#0F172A] mt-1">
                      {selectedProject.progressPercent}%
                    </p>
                  </div>
                </div>
                <div className="mt-4 w-full h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#2563EB]"
                    style={{ width: `${selectedProject.progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Approved Scope */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-3">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  Approved Project Scope (v{selectedProject.approvedScopeVersion || 1})
                </h2>
                <p className="text-sm text-[#334155] leading-relaxed">
                  {selectedProject.approvedScopeSummary}
                </p>
                {selectedProject.approvedRequirements && (
                  <div className="divide-y divide-[#F1F5F9] pt-2">
                    {selectedProject.approvedRequirements.map((r, i) => (
                      <div key={i} className="py-2 flex items-start justify-between gap-3 text-sm">
                        <div>
                          <p className="font-medium text-[#0F172A]">{r.title}</p>
                          <p className="text-xs text-[#64748B]">{r.description}</p>
                        </div>
                        <span className="font-mono text-xs text-[#2563EB] shrink-0">{r.priority}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Published Milestones */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  Published Delivery Milestones ({projMilestones.length})
                </h2>
                {projMilestones.length === 0 ? (
                  <p className="text-sm text-[#64748B]">Milestones will appear once published.</p>
                ) : (
                  <div className="space-y-3">
                    {projMilestones.map((m) => (
                      <div key={m.id} className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm font-semibold text-[#0F172A]">{m.title}</p>
                          <span className={`text-xs font-semibold ${milestoneStatusColor(m.status)}`}>
                            {m.status} ({m.progressPercent}%)
                          </span>
                        </div>
                        {m.description && (
                          <p className="text-xs text-[#475569] mt-1">{m.description}</p>
                        )}
                        <p className="text-[11px] font-mono text-[#64748B] mt-2">
                          Target Date: {m.targetDate || 'TBD'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Published Progress Updates */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  Progress Updates ({projUpdates.length})
                </h2>
                {projUpdates.length === 0 ? (
                  <p className="text-sm text-[#64748B]">
                    Your Project Manager will publish progress summaries here.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F1F5F9]">
                    {projUpdates.map((u) => (
                      <div key={u.id} className="py-3.5">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold text-[#0F172A]">{u.title}</p>
                          <span className="font-mono text-xs text-[#2563EB]">{u.progressPercent}%</span>
                        </div>
                        <p className="text-sm text-[#475569] mt-1">{u.summary}</p>
                        <p className="text-xs text-[#64748B] mt-1">
                          {u.publishedByName} · {formatFirestoreDateTime(u.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Client Messages */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#2563EB]" />
                  Agency Messages
                </h2>
                <form onSubmit={handleSendMessage} className="flex gap-2">
                  <input
                    type="text"
                    value={msgText}
                    onChange={(e) => setMsgText(e.target.value)}
                    placeholder="Send a message to your Project Manager..."
                    className="flex-1 px-3.5 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={!msgText.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </button>
                </form>
                <div className="divide-y divide-[#F1F5F9]">
                  {projMessages.map((m) => (
                    <div key={m.id} className="py-3">
                      <p className="text-xs font-semibold text-[#0F172A]">
                        {m.authorName}{' '}
                        <span className="font-normal text-[#64748B]">
                          · {formatFirestoreDateTime(m.createdAt)}
                        </span>
                      </p>
                      <p className="text-sm text-[#334155] mt-1">{m.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Tab: Projects List */}
          {tab === 'projects' && !selectedProject && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0F172A]">My Projects</h1>
                <p className="text-sm text-[#64748B] mt-0.5">
                  Track your approved scopes, published milestones, and progress updates.
                </p>
              </div>
              {projects.length === 0 ? (
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
                  <p className="text-sm font-semibold text-[#0F172A]">No active projects yet</p>
                  <p className="text-xs text-[#64748B] mt-1">
                    Submit a project brief or check My Requests to review briefs awaiting approval.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => void openProjectDetail(p)}
                      className="text-left bg-white border border-[#E2E8F0] hover:border-[#2563EB] rounded-xl p-5 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-[#2563EB]">{p.referenceCode}</span>
                        <span className={`font-semibold ${projectStatusColor(p.status)}`}>
                          {p.status}
                        </span>
                      </div>
                      <h2 className="font-display text-base font-bold text-[#0F172A] mt-2">
                        {p.name}
                      </h2>
                      <p className="text-xs text-[#64748B] mt-1">PM: {p.managerName}</p>
                      <div className="mt-4">
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-[#64748B]">Overall Progress</span>
                          <span className="font-mono font-bold tabular-nums">{p.progressPercent}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#2563EB]"
                            style={{ width: `${p.progressPercent}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab: My Requests & Clarifications */}
          {tab === 'requests' && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0F172A]">
                  My Project Requests & Clarifications
                </h1>
                <p className="text-sm text-[#64748B] mt-0.5">
                  Review submitted briefs and answer agency clarification questions.
                </p>
              </div>
              {requests.length === 0 ? (
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center text-sm text-[#64748B]">
                  You haven’t submitted any requests yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {requests.map((r) => {
                    const clrs = clarificationsByReq[r.id] || [];
                    return (
                      <div
                        key={r.id}
                        className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="font-mono text-xs text-[#2563EB]">{r.referenceCode}</p>
                            <h2 className="font-display text-base font-bold text-[#0F172A] mt-0.5">
                              {r.projectTitle}
                            </h2>
                            <p className="text-xs text-[#64748B] mt-0.5">
                              {r.projectCategory} · Submitted {formatFirestoreDate(r.createdAt)}
                            </p>
                          </div>
                          <span className={`text-xs font-semibold ${requestStatusColor(r.status)}`}>
                            {r.status}
                          </span>
                        </div>

                        {clrs.length > 0 && (
                          <div className="pt-3 border-t border-[#E2E8F0] space-y-3">
                            <p className="text-xs font-semibold text-[#0F172A]">
                              Clarification Questions ({clrs.length})
                            </p>
                            {clrs.map((c) => (
                              <div
                                key={c.id}
                                className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2"
                              >
                                <p className="text-sm font-medium text-[#0F172A]">{c.question}</p>
                                {c.status === 'answered' ? (
                                  <p className="text-xs text-[#16A34A]">
                                    <strong>Your Answer:</strong> {c.answer}
                                  </p>
                                ) : (
                                  <div className="flex gap-2">
                                    <input
                                      type="text"
                                      value={answerDrafts[c.id] || ''}
                                      onChange={(e) =>
                                        setAnswerDrafts((prev) => ({
                                          ...prev,
                                          [c.id]: e.target.value,
                                        }))
                                      }
                                      placeholder="Type your response..."
                                      className="flex-1 px-3 py-1.5 text-sm bg-white border border-[#CBD5E1] rounded-lg"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => void handleAnswerClarification(r.id, c.id)}
                                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
                                    >
                                      Submit Answer
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab: Shared Documents */}
          {tab === 'documents' && (
            <div className="space-y-5">
              <h1 className="font-display text-2xl font-bold text-[#0F172A]">Shared Documents</h1>
              <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#F1F5F9]">
                {files.length === 0 ? (
                  <p className="p-8 text-center text-sm text-[#64748B]">
                    No shared deliverables or brief attachments yet.
                  </p>
                ) : (
                  files.map((f) => (
                    <div key={f.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-[#0F172A]">{f.fileName}</p>
                        <p className="text-xs text-[#64748B]">
                          {f.category} · {formatBytes(f.sizeBytes)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDownloadFile(f.storageKey)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Tab: Notifications */}
          {tab === 'notifications' && (
            <div className="space-y-5">
              <h1 className="font-display text-2xl font-bold text-[#0F172A]">Notifications</h1>
              <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#F1F5F9]">
                {notifications.length === 0 ? (
                  <p className="p-8 text-center text-sm text-[#64748B]">No notifications yet.</p>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className="p-4 flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">{n.title}</p>
                        <p className="text-xs text-[#475569] mt-0.5">{n.message}</p>
                      </div>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={async () => {
                            await markNotificationRead(n.id);
                            await loadPortalData();
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Read
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Tab: Profile */}
          {tab === 'profile' && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await updateMyProfile(profile.uid, {
                  displayName: editName,
                  phone: editPhone,
                  companyName: editCompany,
                  email: privateContact?.email || '',
                });
                await onRefreshProfile();
                toast('Client profile saved', 'success');
              }}
              className="bg-white border border-[#E2E8F0] rounded-xl p-6 max-w-lg space-y-4"
            >
              <h1 className="font-display text-xl font-bold text-[#0F172A]">Client Profile</h1>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Company</label>
                <input
                  type="text"
                  value={editCompany}
                  onChange={(e) => setEditCompany(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Phone</label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
              >
                Save Changes
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
