import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  XCircle,
  FolderPlus,
  Send,
  Plus,
  Trash2,
  AlertTriangle,
  Download,
  History,
  MessageSquare,
  Save,
  ShieldAlert,
} from 'lucide-react';
import type {
  AiBriefAnalysis,
  AiRequirement,
  BriefAiRun,
  ClarificationItem,
  ProjectRequest,
  StoredFileRecord,
  UserProfile,
} from '../../types/domain.ts';
import { authFetch } from '../../lib/firebase.ts';
import {
  approveRequestScope,
  askClarificationQuestion,
  convertApprovedRequestToProject,
  formatFirestoreDate,
  formatFirestoreDateTime,
  getProjectRequestById,
  listAiRuns,
  listClarifications,
  listFiles,
  rejectProjectRequest,
  saveAiRunAndDraftScope,
  updateDraftScopeAndNotes,
} from '../../lib/firestore-service.ts';
import { formatBytes, requestStatusColor } from '../../lib/utils.ts';
import { useFeedback } from '../ui/ToastAndConfirm.tsx';

interface RequestDetailWorkbenchProps {
  request: ProjectRequest;
  profile: UserProfile;
  teamUsers: UserProfile[];
  onBack: () => void;
  onRefreshAll: () => Promise<void>;
  onOpenConvertedProject: (projectId: string) => void;
}

export function RequestDetailWorkbench({
  request: initialRequest,
  profile,
  teamUsers,
  onBack,
  onRefreshAll,
  onOpenConvertedProject,
}: RequestDetailWorkbenchProps) {
  const { toast, confirm } = useFeedback();

  const [request, setRequest] = useState<ProjectRequest>(initialRequest);
  const [draftScope, setDraftScope] = useState<AiBriefAnalysis | null>(
    initialRequest.draftScope || null
  );
  const [internalNotes, setInternalNotes] = useState(initialRequest.internalNotes || '');
  const [aiRuns, setAiRuns] = useState<BriefAiRun[]>([]);
  const [clarifications, setClarifications] = useState<ClarificationItem[]>([]);
  const [files, setFiles] = useState<StoredFileRecord[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<
    'analysis' | 'brief' | 'clarifications' | 'history'
  >('analysis');

  const [analyzing, setAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [approving, setApproving] = useState(false);
  const [converting, setConverting] = useState(false);
  const [newQuestion, setNewQuestion] = useState('');
  const [sendingQuestion, setSendingQuestion] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const canManage = profile.role === 'agency_admin' || profile.role === 'project_manager';

  const loadDetails = useCallback(async () => {
    try {
      const [freshReq, runs, clrs, reqFiles] = await Promise.all([
        getProjectRequestById(initialRequest.id),
        listAiRuns(initialRequest.id),
        listClarifications(initialRequest.id),
        listFiles(profile.role, profile.uid, { requestId: initialRequest.id }),
      ]);
      if (freshReq) {
        setRequest(freshReq);
        setDraftScope(freshReq.draftScope || null);
        setInternalNotes(freshReq.internalNotes || '');
      }
      setAiRuns(runs);
      setClarifications(clrs);
      setFiles(reqFiles);
    } catch (err) {
      console.error('Failed to load request details:', err);
    }
  }, [initialRequest.id, profile.role, profile.uid]);

  useEffect(() => {
    void loadDetails();
  }, [loadDetails]);

  const runAiAnalysis = async (demoMode = false) => {
    if (!canManage) return;
    setAnalyzing(true);
    setAiError(null);
    try {
      const res = await authFetch('/api/ai/analyze-brief', {
        method: 'POST',
        body: JSON.stringify({
          projectTitle: request.projectTitle,
          projectCategory: request.projectCategory,
          companyName: request.companyName,
          industry: request.industry || '',
          projectDescription: request.projectDescription,
          businessObjectives: request.businessObjectives || '',
          problemStatement: request.problemStatement || '',
          targetAudience: request.targetAudience || '',
          requiredFeatures: request.requiredFeatures || '',
          optionalFeatures: request.optionalFeatures || '',
          integrations: request.integrations || '',
          technicalPreferences: request.technicalPreferences || '',
          existingSystems: request.existingSystems || '',
          constraints: request.constraints || '',
          budgetRange: request.budgetRange || '',
          preferredDeadline: request.preferredDeadline || '',
          urgency: request.urgency,
          additionalInfo: request.additionalInfo || '',
          demoMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || 'AI provider returned an error.';
        setAiError(msg);
        await saveAiRunAndDraftScope({
          request,
          actor: profile,
          provider: demoMode ? 'BRIEFORA Demo Simulator' : 'Google Gemini API',
          modelName: demoMode ? 'demo-template-v1' : 'gemini-4-hydrogen',
          mode: demoMode ? 'demo' : 'live',
          executionStatus: 'failed',
          errorMessage: msg,
        });
        await loadDetails();
        toast('AI analysis could not complete', 'error', msg);
        return;
      }

      const analysis = data.analysis as AiBriefAnalysis;
      await saveAiRunAndDraftScope({
        request,
        actor: profile,
        provider: data.provider,
        modelName: data.modelName,
        mode: data.mode,
        executionStatus: 'completed',
        output: analysis,
      });

      setDraftScope(analysis);
      await loadDetails();
      await onRefreshAll();
      toast(
        demoMode ? 'Demo simulation draft generated' : 'Gemini AI brief analysis generated',
        'success',
        'Review and edit the draft before human approval.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error calling AI service.';
      setAiError(msg);
      toast('AI request failed', 'error', msg);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!canManage) return;
    setSavingDraft(true);
    try {
      await updateDraftScopeAndNotes({
        request,
        actor: profile,
        draftScope: draftScope || undefined,
        internalNotes,
      });
      await loadDetails();
      toast('Draft scope and internal notes saved', 'success');
    } catch (err) {
      toast('Save failed', 'error', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleApproveScope = async () => {
    if (!canManage || !draftScope) return;
    const ok = await confirm({
      title: 'Approve Project Scope?',
      description: `You are signing off as ${profile.displayName} on version ${(request.approvedScopeVersion || 0) + 1} of the scope for "${request.projectTitle}". This will notify the client and unlock project conversion.`,
      confirmLabel: 'Approve Scope',
    });
    if (!ok) return;

    setApproving(true);
    try {
      await approveRequestScope({
        request,
        actor: profile,
        draftScope,
        internalNotes,
      });
      await loadDetails();
      await onRefreshAll();
      toast('Scope approved and version recorded', 'success');
    } catch (err) {
      toast('Approval failed', 'error', err instanceof Error ? err.message : 'Check permissions.');
    } finally {
      setApproving(false);
    }
  };

  const handleReject = async () => {
    if (!canManage || !rejectReason.trim()) return;
    try {
      await rejectProjectRequest({
        request,
        actor: profile,
        rejectionReason: rejectReason,
      });
      setRejectModalOpen(false);
      setRejectReason('');
      await loadDetails();
      await onRefreshAll();
      toast('Request marked as Rejected', 'info');
    } catch (err) {
      toast('Rejection failed', 'error', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const handleConvertProject = async () => {
    if (!canManage || request.status !== 'Approved' || request.convertedProjectId) return;
    const ok = await confirm({
      title: 'Convert Approved Scope Into Project?',
      description: `This atomically creates a new delivery project with ${draftScope?.suggested_phases.length || 0} milestones and ${
        draftScope?.suggested_phases.reduce((sum, p) => sum + p.tasks.length, 0) || 0
      } Kanban tasks. Duplicate conversions are prevented automatically.`,
      confirmLabel: 'Create Project & Tasks',
    });
    if (!ok) return;

    setConverting(true);
    try {
      const staffIds = teamUsers
        .filter((u) => u.status === 'active' && u.role !== 'client')
        .map((u) => u.uid);
      const projectId = await convertApprovedRequestToProject({
        request,
        actor: profile,
        memberUids: staffIds,
      });
      await loadDetails();
      await onRefreshAll();
      toast('Project, milestones, and Kanban tasks created', 'success');
      onOpenConvertedProject(projectId);
    } catch (err) {
      toast('Conversion failed', 'error', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setConverting(false);
    }
  };

  const handleSendClarification = async (questionText: string) => {
    if (!canManage || !questionText.trim()) return;
    setSendingQuestion(true);
    try {
      await askClarificationQuestion({
        request,
        actor: profile,
        question: questionText,
      });
      setNewQuestion('');
      await loadDetails();
      await onRefreshAll();
      toast('Clarification question sent to client', 'success');
    } catch (err) {
      toast('Failed to send question', 'error', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setSendingQuestion(false);
    }
  };

  const handleDownloadFile = async (storageKey: string) => {
    try {
      const res = await authFetch('/api/files/sign-download', {
        method: 'POST',
        body: JSON.stringify({ storageKey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to sign download URL');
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

  const updateRequirement = (idx: number, patch: Partial<AiRequirement>) => {
    if (!draftScope) return;
    const nextReqs = draftScope.requirements.map((r, i) => (i === idx ? { ...r, ...patch } : r));
    setDraftScope({ ...draftScope, requirements: nextReqs });
  };

  const addRequirement = () => {
    if (!draftScope) return;
    setDraftScope({
      ...draftScope,
      requirements: [
        ...draftScope.requirements,
        {
          title: 'New Requirement',
          description: 'Describe acceptance expectations clearly.',
          priority: 'Should',
          source: 'Client',
        },
      ],
    });
  };

  const removeRequirement = (idx: number) => {
    if (!draftScope) return;
    setDraftScope({
      ...draftScope,
      requirements: draftScope.requirements.filter((_, i) => i !== idx),
    });
  };

  const latestRun = aiRuns[0];

  return (
    <div className="space-y-6">
      {/* Header & Lifecycle Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#0F172A] mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Project Requests
          </button>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-mono text-xs font-semibold text-[#2563EB]">
              {request.referenceCode}
            </span>
            <span className="text-[#CBD5E1]">·</span>
            <span className={`text-xs font-semibold ${requestStatusColor(request.status)}`}>
              {request.status}
            </span>
            <span className="text-[#CBD5E1]">·</span>
            <span className="text-xs text-[#64748B]">
              {request.companyName} ({request.clientName})
            </span>
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight mt-1">
            {request.projectTitle}
          </h1>
        </div>

        {/* Manager Action Controls */}
        {canManage && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {request.status !== 'Converted' && (
              <>
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => void runAiAnalysis(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {analyzing ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {analyzing
                    ? 'Analyzing with Gemini...'
                    : draftScope
                      ? 'Regenerate AI Brief'
                      : 'Run Gemini AI Analyst'}
                </button>

                {draftScope && (
                  <button
                    type="button"
                    disabled={savingDraft}
                    onClick={handleSaveDraft}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingDraft ? 'Saving...' : 'Save Edits'}
                  </button>
                )}

                {draftScope && request.status !== 'Approved' && (
                  <button
                    type="button"
                    disabled={approving}
                    onClick={handleApproveScope}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {approving ? 'Approving...' : 'Approve Scope'}
                  </button>
                )}

                {request.status === 'Approved' && !request.convertedProjectId && (
                  <button
                    type="button"
                    disabled={converting}
                    onClick={handleConvertProject}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    {converting ? 'Converting...' : 'Convert to Project'}
                  </button>
                )}

                {request.status !== 'Rejected' && (
                  <button
                    type="button"
                    onClick={() => setRejectModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#DC2626] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject
                  </button>
                )}
              </>
            )}

            {request.convertedProjectId && (
              <button
                type="button"
                onClick={() => onOpenConvertedProject(request.convertedProjectId!)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Open Converted Project
              </button>
            )}
          </div>
        )}
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-[#E2E8F0] overflow-x-auto">
        {[
          { id: 'analysis', label: 'AI Brief Analyst & Scope' },
          { id: 'brief', label: 'Original Client Brief & Files' },
          { id: 'clarifications', label: `Clarifications (${clarifications.length})` },
          { id: 'history', label: `AI Runs & Approval History (${aiRuns.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSubTab(tab.id as typeof activeSubTab)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === tab.id
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Recoverable AI Provider Error Banner */}
      {aiError && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#991B1B]">
                Live Gemini Analysis Encountered an Error
              </p>
              <p className="text-xs text-[#B91C1C] mt-0.5 leading-relaxed">
                {aiError} Your original client request is safely preserved.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void runAiAnalysis(false)}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg cursor-pointer"
            >
              Retry Live AI
            </button>
            <button
              type="button"
              onClick={() => void runAiAnalysis(true)}
              className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-lg cursor-pointer"
            >
              Run Demo Simulator
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: AI Brief Analyst & Editable Scope */}
      {activeSubTab === 'analysis' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-6">
            {/* Mandatory Human-in-the-Loop Governance Notice */}
            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-[#92400E]">
                <ShieldAlert className="w-4 h-4 text-[#D97706] shrink-0" />
                <span className="font-semibold">AI-generated draft — human review required.</span>
                <span>
                  {request.approvedByName
                    ? `Approved v${request.approvedScopeVersion} by ${request.approvedByName} (${formatFirestoreDateTime(request.approvedAt)}).`
                    : 'AI cannot approve scope, commit to budgets, or publish client updates.'}
                </span>
              </div>
              {latestRun?.mode === 'demo' && (
                <span className="text-[11px] font-mono font-semibold text-[#B45309]">
                  DEMO SIMULATOR OUTPUT (NOT LIVE AI)
                </span>
              )}
            </div>

            {!draftScope ? (
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
                <Sparkles className="w-8 h-8 text-[#2563EB] mx-auto" />
                <h2 className="font-display text-lg font-bold text-[#0F172A] mt-3">
                  Ready for AI Brief Analysis
                </h2>
                <p className="text-sm text-[#64748B] mt-1 max-w-md mx-auto">
                  Run the server-side Gemini AI Brief Analyst to structure this client brief into
                  requirements, risks, clarification questions, milestones, and Kanban tasks.
                </p>
                {canManage && (
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={() => void runAiAnalysis(false)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      {analyzing ? 'Analyzing Brief...' : 'Generate Structured Analysis with Gemini'}
                    </button>
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={() => void runAiAnalysis(true)}
                      className="px-4 py-2.5 text-xs font-medium text-[#475569] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-lg cursor-pointer"
                    >
                      Preview Demo Mode (Simulated)
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Executive Summary & Complexity */}
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-[#0F172A]">
                      Project Summary & Business Objective
                    </h2>
                    <span className="text-xs font-mono text-[#475569]">
                      Complexity: <strong className="text-[#0F172A]">{draftScope.complexity}</strong> · Brief v{request.briefVersion}
                    </span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#64748B] mb-1">
                      Executive Summary (Editable)
                    </label>
                    <textarea
                      rows={3}
                      disabled={!canManage || request.status === 'Converted'}
                      value={draftScope.brief_summary}
                      onChange={(e) =>
                        setDraftScope({ ...draftScope, brief_summary: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#64748B] mb-1">
                      Business Goal
                    </label>
                    <textarea
                      rows={2}
                      disabled={!canManage || request.status === 'Converted'}
                      value={draftScope.business_goal}
                      onChange={(e) =>
                        setDraftScope({ ...draftScope, business_goal: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#64748B] mb-1">Target Users</p>
                    <p className="text-sm text-[#334155]">
                      {draftScope.target_users.join(' · ')}
                    </p>
                  </div>
                </div>

                {/* Editable Requirements Matrix */}
                <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-base font-bold text-[#0F172A]">
                        Structured Requirements ({draftScope.requirements.length})
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        Explicitly distinguishes Client requirements from AI-Suggested additions.
                      </p>
                    </div>
                    {canManage && request.status !== 'Converted' && (
                      <button
                        type="button"
                        onClick={addRequirement}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Requirement
                      </button>
                    )}
                  </div>
                  <div className="divide-y divide-[#F1F5F9]">
                    {draftScope.requirements.map((reqItem, idx) => (
                      <div key={idx} className="p-4 sm:px-6 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <input
                            type="text"
                            disabled={!canManage || request.status === 'Converted'}
                            value={reqItem.title}
                            onChange={(e) => updateRequirement(idx, { title: e.target.value })}
                            className="flex-1 text-sm font-semibold text-[#0F172A] bg-transparent border-b border-transparent focus:border-[#2563EB] focus:outline-none py-0.5"
                          />
                          <div className="flex items-center gap-2 shrink-0">
                            <select
                              disabled={!canManage || request.status === 'Converted'}
                              value={reqItem.source}
                              onChange={(e) =>
                                updateRequirement(idx, {
                                  source: e.target.value as AiRequirement['source'],
                                })
                              }
                              className={`text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2 py-1 ${
                                reqItem.source === 'Client' ? 'text-[#0F172A]' : 'text-[#0284C7]'
                              }`}
                            >
                              <option value="Client">Client Stated</option>
                              <option value="AI Suggested">AI Suggested</option>
                            </select>
                            <select
                              disabled={!canManage || request.status === 'Converted'}
                              value={reqItem.priority}
                              onChange={(e) =>
                                updateRequirement(idx, {
                                  priority: e.target.value as AiRequirement['priority'],
                                })
                              }
                              className="text-xs font-mono bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2 py-1 text-[#2563EB]"
                            >
                              <option value="Must">Must</option>
                              <option value="Should">Should</option>
                              <option value="Could">Could</option>
                              <option value="Wont">Wont</option>
                            </select>
                            {canManage && request.status !== 'Converted' && (
                              <button
                                type="button"
                                onClick={() => removeRequirement(idx)}
                                className="text-[#94A3B8] hover:text-[#DC2626] p-1 cursor-pointer"
                                aria-label="Remove requirement"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <textarea
                          rows={2}
                          disabled={!canManage || request.status === 'Converted'}
                          value={reqItem.description}
                          onChange={(e) => updateRequirement(idx, { description: e.target.value })}
                          className="w-full text-xs text-[#475569] bg-transparent border border-transparent hover:border-[#E2E8F0] focus:border-[#2563EB] focus:bg-[#F8FAFC] rounded p-1.5 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Suggested Development Phases & Tasks */}
                <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#E2E8F0]">
                    <h2 className="font-display text-base font-bold text-[#0F172A]">
                      Recommended Development Phases & Tasks ({draftScope.suggested_phases.length} Phases)
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      Automatically seeds Milestones and Kanban tasks when the approved scope is converted to a Project.
                    </p>
                  </div>
                  <div className="divide-y divide-[#E2E8F0]">
                    {draftScope.suggested_phases.map((phase, pIdx) => (
                      <div key={pIdx} className="p-5 sm:px-6 space-y-3">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <h3 className="text-sm font-bold text-[#0F172A]">{phase.name}</h3>
                            <p className="text-xs text-[#475569] mt-0.5">{phase.objective}</p>
                          </div>
                          <span className="font-mono text-xs text-[#64748B] shrink-0">
                            {phase.tasks.length} tasks
                          </span>
                        </div>
                        {phase.dependency_notes.length > 0 && (
                          <p className="text-xs text-[#64748B]">
                            Dependencies: {phase.dependency_notes.join('; ')}
                          </p>
                        )}
                        <div className="space-y-2 pt-1">
                          {phase.tasks.map((t, tIdx) => (
                            <div
                              key={tIdx}
                              className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-[#0F172A]">
                                  {t.title}
                                </span>
                                <span className="text-[11px] font-mono text-[#2563EB]">
                                  {t.priority}
                                </span>
                              </div>
                              <p className="text-xs text-[#475569] mt-1">{t.description}</p>
                              {t.acceptance_criteria.length > 0 && (
                                <ul className="mt-1.5 space-y-0.5 text-[11px] text-[#64748B] list-disc list-inside">
                                  {t.acceptance_criteria.map((ac, acIdx) => (
                                    <li key={acIdx}>{ac}</li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Right Governance & Risk Sidebar */}
          <div className="lg:col-span-4 space-y-5">
            {/* Internal Manager Notes (Strictly Hidden from Clients) */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-display text-sm font-bold text-[#0F172A]">
                  Internal Agency Notes
                </h3>
                <span className="text-[11px] text-[#64748B]">Agency only</span>
              </div>
              <textarea
                rows={4}
                disabled={!canManage}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Private delivery notes, estimation assumptions, staffing considerations..."
                className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:bg-white focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            {/* Risks & Mitigations */}
            {draftScope && (
              <>
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#0F172A]">
                    Risks & Mitigations ({draftScope.risks.length})
                  </h3>
                  <div className="space-y-3">
                    {draftScope.risks.map((r, i) => (
                      <div key={i} className="text-xs border-b border-[#F1F5F9] pb-2.5 last:border-0 last:pb-0">
                        <p className="font-semibold text-[#B45309]">{r.risk}</p>
                        <p className="text-[#475569] mt-1">Mitigation: {r.mitigation}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Suggested Clarifications (1-Click Send to Client) */}
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#0F172A]">
                    AI-Suggested Clarifications
                  </h3>
                  <div className="space-y-2.5">
                    {draftScope.clarification_questions.map((q, i) => (
                      <div key={i} className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                        <p className="text-xs text-[#334155] leading-relaxed">{q}</p>
                        {canManage && request.status !== 'Converted' && (
                          <button
                            type="button"
                            disabled={sendingQuestion}
                            onClick={() => void handleSendClarification(q)}
                            className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            Send to Client Portal
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Missing Info, Assumptions & Dependencies */}
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4 text-xs">
                  {draftScope.missing_information && draftScope.missing_information.length > 0 && (
                    <div>
                      <h4 className="font-semibold text-[#0F172A] mb-1.5">Missing Information</h4>
                      <ul className="space-y-1 text-[#475569] list-disc list-inside">
                        {draftScope.missing_information.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div>
                    <h4 className="font-semibold text-[#0F172A] mb-1.5">Key Assumptions</h4>
                    <ul className="space-y-1 text-[#475569] list-disc list-inside">
                      {draftScope.assumptions.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold text-[#0F172A] mb-1.5">Technical Dependencies</h4>
                    <ul className="space-y-1 text-[#475569] list-disc list-inside">
                      {draftScope.dependencies.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Original Client Brief & Reference Documents */}
      {activeSubTab === 'brief' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5 text-sm">
            <div>
              <p className="text-xs font-medium text-[#64748B]">Project Description</p>
              <p className="text-[#0F172A] mt-1 leading-relaxed whitespace-pre-wrap">
                {request.projectDescription}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-[#E2E8F0]">
              <div>
                <p className="text-xs font-medium text-[#64748B]">Business Objectives</p>
                <p className="text-[#334155] mt-1">{request.businessObjectives || '—'}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#64748B]">Problem Statement</p>
                <p className="text-[#334155] mt-1">{request.problemStatement || '—'}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#64748B]">Target Audience</p>
                <p className="text-[#334155] mt-1">{request.targetAudience || '—'}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#64748B]">Required Features</p>
                <p className="text-[#334155] mt-1">{request.requiredFeatures || '—'}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#64748B]">Optional Features</p>
                <p className="text-[#334155] mt-1">{request.optionalFeatures || '—'}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#64748B]">Integrations</p>
                <p className="text-[#334155] mt-1">{request.integrations || '—'}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#64748B]">Technical Preferences</p>
                <p className="text-[#334155] mt-1">{request.technicalPreferences || '—'}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#64748B]">Constraints & Existing Systems</p>
                <p className="text-[#334155] mt-1">
                  {[request.existingSystems, request.constraints].filter(Boolean).join(' · ') || '—'}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-5">
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 text-sm space-y-2.5">
              <h3 className="font-display font-bold text-[#0F172A]">Client Contact & Timeline</h3>
              <p className="text-xs text-[#475569]">
                <strong>Contact:</strong> {request.clientName}
              </p>
              <p className="text-xs text-[#475569]">
                <strong>Email:</strong> {request.clientEmail}
              </p>
              <p className="text-xs text-[#475569]">
                <strong>Phone:</strong> {request.clientPhone || '—'}
              </p>
              <p className="text-xs text-[#475569]">
                <strong>Company:</strong> {request.companyName} ({request.industry || 'General'})
              </p>
              <p className="text-xs text-[#475569]">
                <strong>Budget Range:</strong> {request.budgetRange || 'Not specified'}
              </p>
              <p className="text-xs text-[#475569]">
                <strong>Target Deadline:</strong> {request.preferredDeadline || 'Flexible'} ({request.urgency})
              </p>
              <p className="text-xs text-[#475569]">
                <strong>Submitted:</strong> {formatFirestoreDate(request.createdAt)}
              </p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
              <h3 className="font-display text-sm font-bold text-[#0F172A] mb-3">
                Uploaded Reference Documents ({files.length})
              </h3>
              {files.length === 0 ? (
                <p className="text-xs text-[#64748B]">No documents attached to this request.</p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {files.map((f) => (
                    <div key={f.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#0F172A] truncate">{f.fileName}</p>
                        <p className="text-[11px] text-[#64748B] font-mono">
                          {formatBytes(f.sizeBytes)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDownloadFile(f.storageKey)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Clarifications */}
      {activeSubTab === 'clarifications' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Client Clarification Questions
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Questions posted here appear directly in the client’s portal and update the request status.
            </p>
          </div>

          {canManage && request.status !== 'Converted' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendClarification(newQuestion);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                value={newQuestion}
                onChange={(e) => setNewQuestion(e.target.value)}
                placeholder="Ask the client a targeted scope or integration question..."
                className="flex-1 px-3.5 py-2 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg focus:bg-white focus:border-[#2563EB] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sendingQuestion || !newQuestion.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg whitespace-nowrap cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Send Question
              </button>
            </form>
          )}

          {clarifications.length === 0 ? (
            <p className="text-sm text-[#64748B] py-4">No clarification questions sent yet.</p>
          ) : (
            <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
              {clarifications.map((c) => (
                <div key={c.id} className="py-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#0F172A]">
                      Asked by {c.askedByName} · {formatFirestoreDateTime(c.createdAt)}
                    </span>
                    <span
                      className={`font-semibold ${
                        c.status === 'answered' ? 'text-[#16A34A]' : 'text-[#D97706]'
                      }`}
                    >
                      {c.status === 'answered' ? 'Answered' : 'Awaiting Client'}
                    </span>
                  </div>
                  <p className="text-sm text-[#0F172A]">{c.question}</p>
                  {c.answer && (
                    <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm text-[#334155]">
                      <span className="text-xs font-semibold text-[#16A34A] block mb-1">
                        Client Response
                      </span>
                      {c.answer}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: AI Run History & Approval Audit */}
      {activeSubTab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <History className="w-4 h-4 text-[#2563EB]" />
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                AI Analysis Run History
              </h2>
            </div>
            {aiRuns.length === 0 ? (
              <p className="text-sm text-[#64748B]">No AI executions recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {aiRuns.map((run) => (
                  <div key={run.id} className="py-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#0F172A]">
                        {run.provider} · {run.modelName}
                      </span>
                      <span
                        className={`font-semibold ${
                          run.executionStatus === 'completed' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                        }`}
                      >
                        {run.executionStatus} ({run.mode})
                      </span>
                    </div>
                    <p className="text-[#64748B]">
                      Brief v{run.briefVersion} · {formatFirestoreDateTime(run.createdAt)}
                    </p>
                    {run.errorMessage && (
                      <p className="text-[#DC2626]">{run.errorMessage}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Scope Approval & Governance Record
            </h2>
            {request.approvedByName ? (
              <div className="p-4 bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg text-sm space-y-1">
                <p className="font-semibold text-[#166534]">
                  Scope Version {request.approvedScopeVersion} Approved
                </p>
                <p className="text-xs text-[#15803D]">
                  Approver: {request.approvedByName} ({request.approvedByUid})
                </p>
                <p className="text-xs text-[#15803D]">
                  Timestamp: {formatFirestoreDateTime(request.approvedAt)}
                </p>
              </div>
            ) : (
              <p className="text-sm text-[#64748B]">
                This brief has not received human manager scope approval yet.
              </p>
            )}
            {request.rejectionReason && (
              <div className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-sm">
                <p className="font-semibold text-[#991B1B]">Rejection Reason</p>
                <p className="text-xs text-[#B91C1C] mt-1">{request.rejectionReason}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E2E8F0] rounded-xl max-w-md w-full p-6 shadow-xl">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Reject Project Request
            </h3>
            <p className="text-xs text-[#64748B] mt-1">
              Provide a clear rationale for rejecting {request.referenceCode}.
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Out of current technical scope or timeline constraints..."
              className="mt-3 w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#DC2626]"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[#334155] border border-[#E2E8F0] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!rejectReason.trim()}
                onClick={() => void handleReject()}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-50 rounded-lg cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
