import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import type {
  ActivityEvent,
  AiBriefAnalysis,
  AiRequirement,
  BriefAiRun,
  ClarificationItem,
  ClientIntakeInput,
  CommentItem,
  FileCategory,
  Milestone,
  MilestoneStatus,
  NotificationItem,
  NotificationType,
  Organization,
  OrganizationInvitation,
  Project,
  ProjectHealth,
  ProjectRequest,
  ProjectStatus,
  ProjectUpdate,
  RequestStatus,
  RequestTracker,
  StoredFileRecord,
  Task,
  TaskPriority,
  TaskStatus,
  UserPrivateContact,
  UserProfile,
  UserRole,
} from '../types/domain.ts';

export const DEFAULT_ORG_ID = 'org_vireleo';
export const BOOTSTRAP_ADMIN_EMAIL = 'mallasaivardan@gmail.com';

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateReferenceCode(): string {
  const year = new Date().getFullYear();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `BRF-${year}-${suffix}`;
}

export function formatFirestoreDate(val: unknown): string {
  if (!val) return '—';
  if (val instanceof Timestamp) {
    return val.toDate().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    const secs = (val as { seconds: number }).seconds;
    return new Date(secs * 1000).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  if (typeof val === 'string') {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
    return val;
  }
  return '—';
}

export function formatFirestoreDateTime(val: unknown): string {
  if (!val) return 'Just now';
  if (val instanceof Timestamp) {
    return val.toDate().toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    const secs = (val as { seconds: number }).seconds;
    return new Date(secs * 1000).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Just now';
}

// =========================================================================
// User Profile & Organization Bootstrap
// =========================================================================
export async function syncSignedInUserProfile(
  fbUser: User
): Promise<{ profile: UserProfile; privateContact: UserPrivateContact | null }> {
  const userRef = doc(db, 'users', fbUser.uid);
  const privateRef = doc(db, 'users', fbUser.uid, 'private', 'contact');
  try {
    const snap = await getDoc(userRef);
    let profile: UserProfile;

    if (!snap.exists()) {
      const isOwnerAdmin =
        fbUser.emailVerified && fbUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
      const role: UserRole = isOwnerAdmin ? 'agency_admin' : 'client';
      const newProfile = {
        uid: fbUser.uid,
        displayName: (fbUser.displayName || fbUser.email?.split('@')[0] || 'Workspace User').slice(0, 120),
        role,
        status: 'active' as const,
        organizationId: DEFAULT_ORG_ID,
        title: isOwnerAdmin ? 'Agency Principal' : 'Client Stakeholder',
        avatarUrl: (fbUser.photoURL || '').slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, newProfile);
      const freshSnap = await getDoc(userRef);
      profile = { id: freshSnap.id, ...(freshSnap.data() as Omit<UserProfile, 'id'>) };

      // Ensure default organization exists if bootstrap admin
      if (isOwnerAdmin) {
        const orgRef = doc(db, 'organizations', DEFAULT_ORG_ID);
        const orgSnap = await getDoc(orgRef);
        if (!orgSnap.exists()) {
          await setDoc(orgRef, {
            name: 'VIRELEO Digital Agency',
            slug: 'vireleo-digital',
            primaryEmail: fbUser.email || 'ops@briefora.ai',
            defaultCurrency: 'USD',
            requireHumanApproval: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } else {
      profile = { id: snap.id, ...(snap.data() as Omit<UserProfile, 'id'>) };
    }

    // Upsert private contact info
    const privSnap = await getDoc(privateRef);
    let privateContact: UserPrivateContact | null = null;
    if (!privSnap.exists()) {
      const contactPayload = {
        uid: fbUser.uid,
        email: (fbUser.email || '').slice(0, 180),
        phone: '',
        companyName: profile.role === 'client' ? '' : 'VIRELEO Digital Agency',
        industry: '',
        updatedAt: serverTimestamp(),
      };
      await setDoc(privateRef, contactPayload);
      privateContact = {
        uid: fbUser.uid,
        email: contactPayload.email,
        phone: '',
        companyName: contactPayload.companyName,
        industry: '',
      };
    } else {
      privateContact = privSnap.data() as UserPrivateContact;
    }

    return { profile, privateContact };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${fbUser.uid}`);
  }
}

export async function updateMyProfile(
  uid: string,
  updates: {
    displayName: string;
    title?: string;
    phone?: string;
    companyName?: string;
    industry?: string;
    email: string;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.trim().slice(0, 120),
      title: (updates.title || '').trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    await setDoc(
      doc(db, 'users', uid, 'private', 'contact'),
      {
        uid,
        email: updates.email.trim().slice(0, 180),
        phone: (updates.phone || '').trim().slice(0, 40),
        companyName: (updates.companyName || '').trim().slice(0, 140),
        industry: (updates.industry || '').trim().slice(0, 100),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function getOrganization(orgId = DEFAULT_ORG_ID): Promise<Organization | null> {
  try {
    const snap = await getDoc(doc(db, 'organizations', orgId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Organization, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `organizations/${orgId}`);
  }
}

export async function updateOrganization(
  orgId: string,
  data: { name: string; primaryEmail: string; defaultCurrency: string; requireHumanApproval: boolean }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'organizations', orgId), {
      name: data.name.trim().slice(0, 120),
      primaryEmail: data.primaryEmail.trim().slice(0, 180),
      defaultCurrency: data.defaultCurrency.trim().slice(0, 10),
      requireHumanApproval: data.requireHumanApproval,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organizations/${orgId}`);
  }
}

// =========================================================================
// Activity Logs & Notifications
// =========================================================================
export async function logActivity(params: {
  actorUid?: string;
  actorName: string;
  actorRole: string;
  eventType: string;
  entityType: string;
  entityId: string;
  summary: string;
}): Promise<void> {
  const id = makeId('act');
  try {
    await setDoc(doc(db, 'activity_logs', id), {
      organizationId: DEFAULT_ORG_ID,
      actorUid: (params.actorUid || '').slice(0, 128),
      actorName: params.actorName.slice(0, 120),
      actorRole: params.actorRole.slice(0, 40),
      eventType: params.eventType.slice(0, 80),
      entityType: params.entityType.slice(0, 60),
      entityId: params.entityId.slice(0, 128),
      summary: params.summary.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    // Do not break user flow if audit logging hits a transient error, but report clearly
    console.error('Activity log write failed:', error);
  }
}

export async function listActivityLogs(maxItems = 80): Promise<ActivityEvent[]> {
  try {
    const q = query(
      collection(db, 'activity_logs'),
      orderBy('createdAt', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityEvent, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'activity_logs');
  }
}

export async function createNotification(params: {
  recipientUid: string;
  type: NotificationType;
  title: string;
  message: string;
  linkPath?: string;
}): Promise<void> {
  if (!params.recipientUid) return;
  const id = makeId('ntf');
  try {
    await setDoc(doc(db, 'notifications', id), {
      recipientUid: params.recipientUid.slice(0, 128),
      type: params.type,
      title: params.title.slice(0, 160),
      message: params.message.slice(0, 600),
      linkPath: (params.linkPath || '').slice(0, 200),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.error('Notification creation skipped:', error);
  }
}

export async function listMyNotifications(uid: string): Promise<NotificationItem[]> {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
  }
}

// =========================================================================
// Public Visitor Request Submission & Tracker Lookup
// =========================================================================
export async function submitProjectRequest(params: {
  input: ClientIntakeInput;
  idempotencyKey: string;
  clientUid?: string;
  uploadedFiles?: Array<{
    storageKey: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  }>;
}): Promise<{ requestId: string; referenceCode: string }> {
  const requestId = `req_${params.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60)}`;
  const referenceCode = generateReferenceCode();
  const batch = writeBatch(db);

  const requestRef = doc(db, 'project_requests', requestId);
  const trackerRef = doc(db, 'request_trackers', referenceCode);

  const payload = {
    organizationId: DEFAULT_ORG_ID,
    referenceCode,
    idempotencyKey: params.idempotencyKey.slice(0, 128),
    clientUid: (params.clientUid || '').slice(0, 128),
    clientName: params.input.clientName.trim().slice(0, 120),
    clientEmail: params.input.clientEmail.trim().toLowerCase().slice(0, 180),
    clientPhone: (params.input.clientPhone || '').trim().slice(0, 40),
    companyName: params.input.companyName.trim().slice(0, 140),
    industry: (params.input.industry || '').trim().slice(0, 100),
    projectTitle: params.input.projectTitle.trim().slice(0, 160),
    projectCategory: params.input.projectCategory,
    projectDescription: params.input.projectDescription.trim().slice(0, 6000),
    businessObjectives: (params.input.businessObjectives || '').trim().slice(0, 3000),
    problemStatement: (params.input.problemStatement || '').trim().slice(0, 3000),
    targetAudience: (params.input.targetAudience || '').trim().slice(0, 1500),
    requiredFeatures: (params.input.requiredFeatures || '').trim().slice(0, 4000),
    optionalFeatures: (params.input.optionalFeatures || '').trim().slice(0, 3000),
    integrations: (params.input.integrations || '').trim().slice(0, 2000),
    technicalPreferences: (params.input.technicalPreferences || '').trim().slice(0, 2000),
    existingSystems: (params.input.existingSystems || '').trim().slice(0, 2000),
    constraints: (params.input.constraints || '').trim().slice(0, 2000),
    budgetRange: (params.input.budgetRange || '').trim().slice(0, 80),
    preferredDeadline: (params.input.preferredDeadline || '').trim().slice(0, 40),
    urgency: params.input.urgency,
    additionalInfo: (params.input.additionalInfo || '').trim().slice(0, 3000),
    status: 'Submitted' as RequestStatus,
    briefVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(requestRef, payload);
  batch.set(trackerRef, {
    referenceCode,
    requestId,
    projectTitle: payload.projectTitle,
    projectCategory: payload.projectCategory,
    status: 'Submitted' as RequestStatus,
    updatedAt: serverTimestamp(),
  });

  for (const file of params.uploadedFiles ?? []) {
    const fileId = makeId('fil');
    batch.set(doc(db, 'files', fileId), {
      organizationId: DEFAULT_ORG_ID,
      requestId,
      clientUid: (params.clientUid || '').slice(0, 128),
      fileName: file.fileName.slice(0, 220),
      mimeType: file.mimeType.slice(0, 120),
      sizeBytes: file.sizeBytes,
      category: 'requirement' as FileCategory,
      storageKey: file.storageKey.slice(0, 260),
      uploadedByUid: (params.clientUid || '').slice(0, 128),
      uploadedByName: payload.clientName,
      clientVisible: true,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `project_requests/${requestId}`);
  }

  await logActivity({
    actorUid: params.clientUid || '',
    actorName: payload.clientName,
    actorRole: params.clientUid ? 'client' : 'visitor',
    eventType: 'request_submitted',
    entityType: 'project_request',
    entityId: requestId,
    summary: `Submitted brief ${referenceCode}: "${payload.projectTitle}" (${payload.companyName})`,
  });

  return { requestId, referenceCode };
}

export async function lookupRequestTracker(referenceCode: string): Promise<RequestTracker | null> {
  const clean = referenceCode.trim().toUpperCase();
  if (!/^BRF-[0-9]{4}-[A-Z0-9]{4,8}$/.test(clean)) {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, 'request_trackers', clean));
    if (!snap.exists()) return null;
    return snap.data() as RequestTracker;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `request_trackers/${clean}`);
  }
}

// =========================================================================
// Project Requests, AI Runs, Clarifications & Human Approval Workflow
// =========================================================================
export async function listProjectRequests(
  role: UserRole,
  uid: string,
  email?: string
): Promise<ProjectRequest[]> {
  try {
    if (role === 'agency_admin' || role === 'project_manager') {
      const q = query(
        collection(db, 'project_requests'),
        orderBy('createdAt', 'desc'),
        limit(100)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectRequest, 'id'>) }));
    }

    // Client strictly scoped query (by uid and verified email)
    const results = new Map<string, ProjectRequest>();
    const qUid = query(
      collection(db, 'project_requests'),
      where('clientUid', '==', uid),
      limit(50)
    );
    const snapUid = await getDocs(qUid);
    snapUid.docs.forEach((d) =>
      results.set(d.id, { id: d.id, ...(d.data() as Omit<ProjectRequest, 'id'>) })
    );

    if (email) {
      const qEmail = query(
        collection(db, 'project_requests'),
        where('clientEmail', '==', email.toLowerCase()),
        limit(50)
      );
      const snapEmail = await getDocs(qEmail);
      snapEmail.docs.forEach((d) =>
        results.set(d.id, { id: d.id, ...(d.data() as Omit<ProjectRequest, 'id'>) })
      );
    }

    return Array.from(results.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'project_requests');
  }
}

export async function getProjectRequestById(requestId: string): Promise<ProjectRequest | null> {
  try {
    const snap = await getDoc(doc(db, 'project_requests', requestId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<ProjectRequest, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `project_requests/${requestId}`);
  }
}

export async function saveAiRunAndDraftScope(params: {
  request: ProjectRequest;
  actor: UserProfile;
  provider: string;
  modelName: string;
  mode: 'live' | 'demo';
  executionStatus: 'completed' | 'failed';
  output?: AiBriefAnalysis;
  errorMessage?: string;
}): Promise<string> {
  const runId = makeId('airun');
  const nextVersion = (params.request.briefVersion || 1) + (params.executionStatus === 'completed' ? 1 : 0);
  const batch = writeBatch(db);

  const runRef = doc(db, 'project_requests', params.request.id, 'ai_runs', runId);
  batch.set(runRef, {
    requestId: params.request.id,
    provider: params.provider.slice(0, 60),
    modelName: params.modelName.slice(0, 80),
    mode: params.mode,
    executionStatus: params.executionStatus,
    briefVersion: nextVersion,
    ...(params.output ? { output: params.output } : {}),
    ...(params.errorMessage ? { errorMessage: params.errorMessage.slice(0, 1000) } : {}),
    createdByUid: params.actor.uid,
    createdAt: serverTimestamp(),
  });

  if (params.executionStatus === 'completed' && params.output) {
    batch.update(doc(db, 'project_requests', params.request.id), {
      status: 'In Review' as RequestStatus,
      draftScope: params.output,
      briefVersion: nextVersion,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'request_trackers', params.request.referenceCode), {
      status: 'In Review' as RequestStatus,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `project_requests/${params.request.id}/ai_runs`);
  }

  await logActivity({
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    eventType: params.executionStatus === 'completed' ? 'ai_analysis_completed' : 'ai_analysis_failed',
    entityType: 'project_request',
    entityId: params.request.id,
    summary:
      params.executionStatus === 'completed'
        ? `Generated AI draft scope (${params.modelName}, ${params.mode}) for ${params.request.referenceCode}`
        : `AI analysis failed (${params.modelName}) for ${params.request.referenceCode}: ${params.errorMessage || 'Provider error'}`,
  });

  return runId;
}

export async function listAiRuns(requestId: string): Promise<BriefAiRun[]> {
  try {
    const q = query(
      collection(db, 'project_requests', requestId, 'ai_runs'),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BriefAiRun, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `project_requests/${requestId}/ai_runs`);
  }
}

export async function updateDraftScopeAndNotes(params: {
  request: ProjectRequest;
  actor: UserProfile;
  draftScope?: AiBriefAnalysis;
  internalNotes?: string;
  status?: RequestStatus;
}): Promise<void> {
  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (params.draftScope !== undefined) updates.draftScope = params.draftScope;
  if (params.internalNotes !== undefined) updates.internalNotes = params.internalNotes.slice(0, 5000);
  if (params.status !== undefined) updates.status = params.status;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'project_requests', params.request.id), updates);
    if (params.status) {
      batch.update(doc(db, 'request_trackers', params.request.referenceCode), {
        status: params.status,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `project_requests/${params.request.id}`);
  }

  await logActivity({
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    eventType: 'scope_edited',
    entityType: 'project_request',
    entityId: params.request.id,
    summary: `Edited scope draft and review notes for ${params.request.referenceCode}`,
  });
}

export async function approveRequestScope(params: {
  request: ProjectRequest;
  actor: UserProfile;
  draftScope: AiBriefAnalysis;
  internalNotes?: string;
}): Promise<void> {
  const approvedVersion = (params.request.approvedScopeVersion || 0) + 1;
  const batch = writeBatch(db);
  batch.update(doc(db, 'project_requests', params.request.id), {
    status: 'Approved' as RequestStatus,
    draftScope: params.draftScope,
    approvedScopeVersion: approvedVersion,
    approvedByUid: params.actor.uid,
    approvedByName: params.actor.displayName,
    approvedAt: serverTimestamp(),
    ...(params.internalNotes !== undefined ? { internalNotes: params.internalNotes.slice(0, 5000) } : {}),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'request_trackers', params.request.referenceCode), {
    status: 'Approved' as RequestStatus,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `project_requests/${params.request.id}`);
  }

  if (params.request.clientUid) {
    await createNotification({
      recipientUid: params.request.clientUid,
      type: 'scope_approved',
      title: `Scope Approved: ${params.request.projectTitle}`,
      message: `Your project scope (v${approvedVersion}) has been reviewed and approved by ${params.actor.displayName}.`,
      linkPath: '/portal',
    });
  }

  await logActivity({
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    eventType: 'scope_approved',
    entityType: 'project_request',
    entityId: params.request.id,
    summary: `Approved scope v${approvedVersion} for ${params.request.referenceCode} ("${params.request.projectTitle}")`,
  });
}

export async function rejectProjectRequest(params: {
  request: ProjectRequest;
  actor: UserProfile;
  rejectionReason: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'project_requests', params.request.id), {
    status: 'Rejected' as RequestStatus,
    rejectionReason: params.rejectionReason.trim().slice(0, 2000),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'request_trackers', params.request.referenceCode), {
    status: 'Rejected' as RequestStatus,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `project_requests/${params.request.id}`);
  }

  await logActivity({
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    eventType: 'request_rejected',
    entityType: 'project_request',
    entityId: params.request.id,
    summary: `Rejected request ${params.request.referenceCode}: ${params.rejectionReason.slice(0, 140)}`,
  });
}

// =========================================================================
// Clarifications
// =========================================================================
export async function listClarifications(requestId: string): Promise<ClarificationItem[]> {
  try {
    const q = query(
      collection(db, 'project_requests', requestId, 'clarifications'),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClarificationItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `project_requests/${requestId}/clarifications`);
  }
}

export async function askClarificationQuestion(params: {
  request: ProjectRequest;
  actor: UserProfile;
  question: string;
}): Promise<void> {
  const id = makeId('clr');
  const batch = writeBatch(db);
  batch.set(doc(db, 'project_requests', params.request.id, 'clarifications', id), {
    requestId: params.request.id,
    question: params.question.trim().slice(0, 1500),
    status: 'open',
    askedByUid: params.actor.uid,
    askedByName: params.actor.displayName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'project_requests', params.request.id), {
    status: 'Needs Clarification' as RequestStatus,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'request_trackers', params.request.referenceCode), {
    status: 'Needs Clarification' as RequestStatus,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `project_requests/${params.request.id}/clarifications`);
  }

  if (params.request.clientUid) {
    await createNotification({
      recipientUid: params.request.clientUid,
      type: 'clarification_asked',
      title: `Clarification Requested: ${params.request.projectTitle}`,
      message: params.question.trim().slice(0, 240),
      linkPath: '/portal',
    });
  }

  await logActivity({
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    eventType: 'clarification_requested',
    entityType: 'project_request',
    entityId: params.request.id,
    summary: `Sent clarification question on ${params.request.referenceCode}`,
  });
}

export async function answerClarificationQuestion(params: {
  requestId: string;
  clarificationId: string;
  actor: UserProfile;
  answer: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'project_requests', params.requestId, 'clarifications', params.clarificationId), {
      answer: params.answer.trim().slice(0, 3000),
      status: 'answered',
      answeredByUid: params.actor.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `project_requests/${params.requestId}/clarifications/${params.clarificationId}`
    );
  }

  await logActivity({
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    eventType: 'clarification_answered',
    entityType: 'project_request',
    entityId: params.requestId,
    summary: `${params.actor.displayName} answered a clarification question.`,
  });
}

// =========================================================================
// Atomic Project Conversion (Prevents Duplicate Conversion)
// =========================================================================
export async function convertApprovedRequestToProject(params: {
  request: ProjectRequest;
  actor: UserProfile;
  memberUids: string[];
}): Promise<string> {
  if (params.request.status !== 'Approved' || params.request.convertedProjectId) {
    throw new Error('Only Approved requests that have not been converted can be turned into a project.');
  }
  if (!params.request.draftScope) {
    throw new Error('An approved structured scope is required before converting to a project.');
  }

  // Deterministic project ID keyed on requestId to guarantee no duplicate project conversion
  const projectId = `prj_${params.request.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60)}`;
  const existingSnap = await getDoc(doc(db, 'projects', projectId));
  if (existingSnap.exists()) {
    throw new Error('A project has already been created from this request.');
  }

  const scope = params.request.draftScope;
  const startDate = new Date().toISOString().slice(0, 10);
  const targetDate =
    params.request.preferredDeadline ||
    new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const uniqueMembers = Array.from(new Set([params.actor.uid, ...params.memberUids])).slice(0, 25);

  const batch = writeBatch(db);
  const projectRef = doc(db, 'projects', projectId);

  batch.set(projectRef, {
    organizationId: DEFAULT_ORG_ID,
    requestId: params.request.id,
    referenceCode: params.request.referenceCode,
    name: params.request.projectTitle.slice(0, 160),
    description: params.request.projectDescription.slice(0, 4000),
    category: params.request.projectCategory,
    clientUid: (params.request.clientUid || '').slice(0, 128),
    clientEmail: params.request.clientEmail.toLowerCase().slice(0, 180),
    clientName: params.request.clientName.slice(0, 120),
    clientCompany: params.request.companyName.slice(0, 140),
    managerUid: params.actor.uid,
    managerName: params.actor.displayName,
    memberUids: uniqueMembers,
    approvedScopeSummary: scope.brief_summary.slice(0, 4000),
    approvedRequirements: scope.requirements.slice(0, 60),
    approvedScopeVersion: params.request.approvedScopeVersion || 1,
    status: 'Planned' as ProjectStatus,
    health: 'On Track' as ProjectHealth,
    startDate,
    targetDate,
    progressPercent: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Create milestones & tasks from approved suggested_phases
  let taskOrder = 0;
  scope.suggested_phases.forEach((phase, phaseIdx) => {
    const milestoneId = makeId(`ms${phaseIdx + 1}`);
    const phaseTarget = new Date(Date.now() + (phaseIdx + 1) * 14 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    batch.set(doc(db, 'projects', projectId, 'milestones', milestoneId), {
      projectId,
      title: phase.name.slice(0, 160),
      description: phase.objective.slice(0, 2000),
      targetDate: phaseTarget,
      status: 'Planned' as MilestoneStatus,
      progressPercent: 0,
      clientVisible: true,
      orderIndex: phaseIdx,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    phase.tasks.forEach((t) => {
      const taskId = makeId('tsk');
      batch.set(doc(db, 'projects', projectId, 'tasks', taskId), {
        projectId,
        milestoneId,
        title: t.title.slice(0, 180),
        description: t.description.slice(0, 3000),
        assigneeUid: '',
        assigneeName: 'Unassigned',
        priority: t.priority as TaskPriority,
        status: 'Backlog' as TaskStatus,
        dueDate: phaseTarget,
        acceptanceCriteria: t.acceptance_criteria.slice(0, 15),
        isBlocked: false,
        blockerNote: '',
        clientVisible: true,
        orderIndex: taskOrder++,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  });

  // Mark request as Converted atomically
  batch.update(doc(db, 'project_requests', params.request.id), {
    status: 'Converted' as RequestStatus,
    convertedProjectId: projectId,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'request_trackers', params.request.referenceCode), {
    status: 'Converted' as RequestStatus,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `projects/${projectId}`);
  }

  if (params.request.clientUid) {
    await createNotification({
      recipientUid: params.request.clientUid,
      type: 'project_created',
      title: `Project Kickoff: ${params.request.projectTitle}`,
      message: `Your approved scope has been converted into an active delivery workspace with ${scope.suggested_phases.length} milestones.`,
      linkPath: '/portal',
    });
  }

  await logActivity({
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    eventType: 'project_created',
    entityType: 'project',
    entityId: projectId,
    summary: `Converted ${params.request.referenceCode} into project "${params.request.projectTitle}" with ${scope.suggested_phases.length} milestones and ${taskOrder} tasks`,
  });

  return projectId;
}

// =========================================================================
// Projects, Milestones, Tasks, Comments, Updates
// =========================================================================
export async function listProjects(
  role: UserRole,
  uid: string,
  email?: string
): Promise<Project[]> {
  try {
    if (role === 'agency_admin' || role === 'project_manager') {
      const q = query(collection(db, 'projects'), orderBy('createdAt', 'desc'), limit(80));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Project, 'id'>) }));
    }

    if (role === 'team_member') {
      const q = query(
        collection(db, 'projects'),
        where('memberUids', 'array-contains', uid),
        limit(50)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Project, 'id'>) }));
    }

    // Client strictly scoped
    const map = new Map<string, Project>();
    const qUid = query(collection(db, 'projects'), where('clientUid', '==', uid), limit(50));
    const snapUid = await getDocs(qUid);
    snapUid.docs.forEach((d) => map.set(d.id, { id: d.id, ...(d.data() as Omit<Project, 'id'>) }));

    if (email) {
      const qEmail = query(
        collection(db, 'projects'),
        where('clientEmail', '==', email.toLowerCase()),
        limit(50)
      );
      const snapEmail = await getDocs(qEmail);
      snapEmail.docs.forEach((d) =>
        map.set(d.id, { id: d.id, ...(d.data() as Omit<Project, 'id'>) })
      );
    }
    return Array.from(map.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'projects');
  }
}

export async function updateProjectDetails(
  projectId: string,
  actor: UserProfile,
  updates: Partial<{
    name: string;
    description: string;
    memberUids: string[];
    status: ProjectStatus;
    health: ProjectHealth;
    startDate: string;
    targetDate: string;
    progressPercent: number;
    approvedScopeSummary: string;
    approvedRequirements: AiRequirement[];
  }>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
  }

  if (updates.status === 'Completed' || updates.status === 'Archived') {
    await logActivity({
      actorUid: actor.uid,
      actorName: actor.displayName,
      actorRole: actor.role,
      eventType: updates.status === 'Completed' ? 'project_completed' : 'project_archived',
      entityType: 'project',
      entityId: projectId,
      summary: `Marked project status as ${updates.status}`,
    });
  }
}

export async function listMilestones(projectId: string, isClient = false): Promise<Milestone[]> {
  try {
    const q = isClient
      ? query(
          collection(db, 'projects', projectId, 'milestones'),
          where('clientVisible', '==', true),
          limit(50)
        )
      : query(
          collection(db, 'projects', projectId, 'milestones'),
          orderBy('orderIndex', 'asc'),
          limit(50)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Milestone, 'id'>) }))
      .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `projects/${projectId}/milestones`);
  }
}

export async function createMilestone(
  projectId: string,
  data: {
    title: string;
    description: string;
    targetDate: string;
    clientVisible: boolean;
    orderIndex: number;
  }
): Promise<string> {
  const id = makeId('ms');
  try {
    await setDoc(doc(db, 'projects', projectId, 'milestones', id), {
      projectId,
      title: data.title.trim().slice(0, 160),
      description: data.description.trim().slice(0, 2000),
      targetDate: data.targetDate.slice(0, 40),
      status: 'Planned' as MilestoneStatus,
      progressPercent: 0,
      clientVisible: data.clientVisible,
      orderIndex: data.orderIndex,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${projectId}/milestones/${id}`);
  }
}

export async function updateMilestone(
  projectId: string,
  milestoneId: string,
  updates: Partial<{
    title: string;
    description: string;
    targetDate: string;
    status: MilestoneStatus;
    progressPercent: number;
    clientVisible: boolean;
  }>,
  actor?: UserProfile,
  clientUid?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'projects', projectId, 'milestones', milestoneId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `projects/${projectId}/milestones/${milestoneId}`
    );
  }

  if (updates.status === 'Completed' && actor) {
    if (clientUid) {
      await createNotification({
        recipientUid: clientUid,
        type: 'milestone_completed',
        title: `Milestone Completed`,
        message: `${updates.title || 'A project milestone'} has been marked complete.`,
        linkPath: '/portal',
      });
    }
    await logActivity({
      actorUid: actor.uid,
      actorName: actor.displayName,
      actorRole: actor.role,
      eventType: 'milestone_completed',
      entityType: 'milestone',
      entityId: milestoneId,
      summary: `Completed milestone ${updates.title || milestoneId}`,
    });
  }
}

export async function deleteMilestone(projectId: string, milestoneId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'milestones', milestoneId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `projects/${projectId}/milestones/${milestoneId}`
    );
  }
}

export async function listTasks(projectId: string, isClient = false): Promise<Task[]> {
  try {
    const q = isClient
      ? query(
          collection(db, 'projects', projectId, 'tasks'),
          where('clientVisible', '==', true),
          limit(150)
        )
      : query(
          collection(db, 'projects', projectId, 'tasks'),
          orderBy('orderIndex', 'asc'),
          limit(150)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Task, 'id'>) }))
      .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `projects/${projectId}/tasks`);
  }
}

export async function recalculateProjectProgress(
  projectId: string,
  allTasks: Task[],
  allMilestones: Milestone[]
): Promise<number> {
  const total = allTasks.length;
  const doneCount = allTasks.filter((t) => t.status === 'Done').length;
  const progressPercent = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  try {
    await updateDoc(doc(db, 'projects', projectId), {
      progressPercent,
      updatedAt: serverTimestamp(),
    });
    // Also update milestone progress if agency staff
    for (const ms of allMilestones) {
      const msTasks = allTasks.filter((t) => t.milestoneId === ms.id);
      if (msTasks.length > 0) {
        const msDone = msTasks.filter((t) => t.status === 'Done').length;
        const msPct = Math.round((msDone / msTasks.length) * 100);
        const msStatus: MilestoneStatus =
          msPct === 100 ? 'Completed' : msPct > 0 ? 'In Progress' : ms.status;
        if (msPct !== ms.progressPercent || msStatus !== ms.status) {
          await updateDoc(doc(db, 'projects', projectId, 'milestones', ms.id), {
            progressPercent: msPct,
            status: msStatus,
            updatedAt: serverTimestamp(),
          }).catch(() => {
            // Team members cannot update milestones directly; safe to ignore
          });
        }
      }
    }
  } catch {
    // Safe fallback if role doesn't allow project progress update
  }
  return progressPercent;
}

export async function createTask(
  projectId: string,
  actor: UserProfile,
  data: {
    milestoneId?: string;
    title: string;
    description: string;
    assigneeUid?: string;
    assigneeName?: string;
    priority: TaskPriority;
    status: TaskStatus;
    dueDate?: string;
    acceptanceCriteria: string[];
    clientVisible: boolean;
    orderIndex: number;
  }
): Promise<string> {
  const id = makeId('tsk');
  try {
    await setDoc(doc(db, 'projects', projectId, 'tasks', id), {
      projectId,
      milestoneId: (data.milestoneId || '').slice(0, 128),
      title: data.title.trim().slice(0, 180),
      description: data.description.trim().slice(0, 3000),
      assigneeUid: (data.assigneeUid || '').slice(0, 128),
      assigneeName: (data.assigneeName || 'Unassigned').slice(0, 120),
      priority: data.priority,
      status: data.status,
      dueDate: (data.dueDate || '').slice(0, 40),
      acceptanceCriteria: data.acceptanceCriteria.filter(Boolean).slice(0, 15),
      isBlocked: false,
      blockerNote: '',
      clientVisible: data.clientVisible,
      orderIndex: data.orderIndex,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${projectId}/tasks/${id}`);
  }

  if (data.assigneeUid && data.assigneeUid !== actor.uid) {
    await createNotification({
      recipientUid: data.assigneeUid,
      type: 'task_assigned',
      title: `Task Assigned: ${data.title}`,
      message: `${actor.displayName} assigned you "${data.title}" (${data.priority} priority).`,
      linkPath: '/tasks',
    });
  }

  await logActivity({
    actorUid: actor.uid,
    actorName: actor.displayName,
    actorRole: actor.role,
    eventType: 'task_created',
    entityType: 'task',
    entityId: id,
    summary: `Created task "${data.title}" assigned to ${data.assigneeName || 'Unassigned'}`,
  });

  return id;
}

export async function updateTask(
  projectId: string,
  taskId: string,
  actor: UserProfile,
  updates: Partial<{
    milestoneId: string;
    title: string;
    description: string;
    assigneeUid: string;
    assigneeName: string;
    priority: TaskPriority;
    status: TaskStatus;
    dueDate: string;
    acceptanceCriteria: string[];
    isBlocked: boolean;
    blockerNote: string;
    clientVisible: boolean;
    orderIndex: number;
  }>,
  taskTitleForLog?: string
): Promise<void> {
  // Enforce Tier 2 payload hygiene for team_member role so Firestore rules never fail
  const payload =
    actor.role === 'team_member'
      ? {
          ...(updates.status !== undefined ? { status: updates.status } : {}),
          ...(updates.isBlocked !== undefined ? { isBlocked: updates.isBlocked } : {}),
          ...(updates.blockerNote !== undefined
            ? { blockerNote: updates.blockerNote.slice(0, 1000) }
            : {}),
          ...(updates.orderIndex !== undefined ? { orderIndex: updates.orderIndex } : {}),
          updatedAt: serverTimestamp(),
        }
      : {
          ...updates,
          updatedAt: serverTimestamp(),
        };

  try {
    await updateDoc(doc(db, 'projects', projectId, 'tasks', taskId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}/tasks/${taskId}`);
  }

  if (updates.assigneeUid && updates.assigneeUid !== actor.uid) {
    await createNotification({
      recipientUid: updates.assigneeUid,
      type: 'task_assigned',
      title: `Task Assigned: ${updates.title || taskTitleForLog || 'Task'}`,
      message: `${actor.displayName} assigned you to "${updates.title || taskTitleForLog || 'a task'}".`,
      linkPath: '/tasks',
    });
  }

  if (updates.status) {
    await logActivity({
      actorUid: actor.uid,
      actorName: actor.displayName,
      actorRole: actor.role,
      eventType: 'task_status_changed',
      entityType: 'task',
      entityId: taskId,
      summary: `Moved task "${updates.title || taskTitleForLog || taskId}" to ${updates.status}`,
    });
  }
}

export async function deleteTask(projectId: string, taskId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `projects/${projectId}/tasks/${taskId}`);
  }
}

export async function listComments(projectId: string, isClient = false): Promise<CommentItem[]> {
  try {
    const q = isClient
      ? query(
          collection(db, 'projects', projectId, 'comments'),
          where('visibility', '==', 'client'),
          limit(100)
        )
      : query(
          collection(db, 'projects', projectId, 'comments'),
          orderBy('createdAt', 'asc'),
          limit(100)
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommentItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `projects/${projectId}/comments`);
  }
}

export async function createComment(params: {
  projectId: string;
  taskId?: string;
  actor: UserProfile;
  body: string;
  visibility: 'internal' | 'client';
}): Promise<void> {
  const id = makeId('cmt');
  const effectiveVisibility = params.actor.role === 'client' ? 'client' : params.visibility;
  try {
    await setDoc(doc(db, 'projects', params.projectId, 'comments', id), {
      projectId: params.projectId,
      taskId: (params.taskId || '').slice(0, 128),
      authorUid: params.actor.uid,
      authorName: params.actor.displayName,
      authorRole: params.actor.role,
      body: params.body.trim().slice(0, 3000),
      visibility: effectiveVisibility,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${params.projectId}/comments/${id}`);
  }
}

export async function listProjectUpdates(projectId: string): Promise<ProjectUpdate[]> {
  try {
    const q = query(
      collection(db, 'projects', projectId, 'updates'),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectUpdate, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `projects/${projectId}/updates`);
  }
}

export async function publishProjectUpdate(params: {
  project: Project;
  actor: UserProfile;
  title: string;
  summary: string;
  progressPercent: number;
}): Promise<void> {
  const id = makeId('upd');
  try {
    await setDoc(doc(db, 'projects', params.project.id, 'updates', id), {
      projectId: params.project.id,
      title: params.title.trim().slice(0, 160),
      summary: params.summary.trim().slice(0, 4000),
      progressPercent: Math.max(0, Math.min(100, Math.round(params.progressPercent))),
      publishedByUid: params.actor.uid,
      publishedByName: params.actor.displayName,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${params.project.id}/updates/${id}`);
  }

  if (params.project.clientUid) {
    await createNotification({
      recipientUid: params.project.clientUid,
      type: 'progress_published',
      title: `Progress Update: ${params.project.name}`,
      message: `${params.title} (${params.progressPercent}% complete)`,
      linkPath: '/portal',
    });
  }

  await logActivity({
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    eventType: 'update_published',
    entityType: 'project',
    entityId: params.project.id,
    summary: `Published client update "${params.title}" (${params.progressPercent}%) on "${params.project.name}"`,
  });
}

// =========================================================================
// Team, Clients & Invitations
// =========================================================================
export async function listWorkspaceUsers(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserProfile, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adminUpdateUserRoleOrStatus(params: {
  targetUser: UserProfile;
  actor: UserProfile;
  role: UserRole;
  status: 'active' | 'inactive';
  title?: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', params.targetUser.uid), {
      role: params.role,
      status: params.status,
      ...(params.title !== undefined ? { title: params.title.slice(0, 120) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.targetUser.uid}`);
  }

  await logActivity({
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    eventType: 'role_changed',
    entityType: 'user',
    entityId: params.targetUser.uid,
    summary: `Updated ${params.targetUser.displayName} to role=${params.role}, status=${params.status}`,
  });
}

export async function listInvitations(): Promise<OrganizationInvitation[]> {
  try {
    const q = query(collection(db, 'invitations'), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<OrganizationInvitation, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'invitations');
  }
}

export async function createInvitation(params: {
  actor: UserProfile;
  email: string;
  displayName: string;
  role: UserRole;
  title: string;
}): Promise<void> {
  const id = makeId('inv');
  try {
    await setDoc(doc(db, 'invitations', id), {
      organizationId: DEFAULT_ORG_ID,
      email: params.email.trim().toLowerCase().slice(0, 180),
      displayName: params.displayName.trim().slice(0, 120),
      role: params.role,
      title: params.title.trim().slice(0, 120),
      status: 'pending',
      invitedByUid: params.actor.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `invitations/${id}`);
  }

  await logActivity({
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    eventType: 'member_invited',
    entityType: 'invitation',
    entityId: id,
    summary: `Invited ${params.email} as ${params.role}`,
  });
}

export async function revokeInvitation(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'invitations', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `invitations/${inviteId}`);
  }
}

// =========================================================================
// Files Metadata
// =========================================================================
export async function listFiles(
  role: UserRole,
  uid: string,
  filters?: { requestId?: string; projectId?: string }
): Promise<StoredFileRecord[]> {
  try {
    let q;
    if (role === 'client') {
      q = query(
        collection(db, 'files'),
        where('clientUid', '==', uid),
        where('clientVisible', '==', true),
        limit(80)
      );
    } else if (filters?.projectId) {
      q = query(collection(db, 'files'), where('projectId', '==', filters.projectId), limit(80));
    } else if (filters?.requestId) {
      q = query(collection(db, 'files'), where('requestId', '==', filters.requestId), limit(80));
    } else {
      q = query(collection(db, 'files'), orderBy('createdAt', 'desc'), limit(100));
    }
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoredFileRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'files');
  }
}

export async function createFileRecord(params: {
  actor: UserProfile;
  requestId?: string;
  projectId?: string;
  taskId?: string;
  clientUid?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  category: FileCategory;
  storageKey: string;
  clientVisible: boolean;
}): Promise<string> {
  const id = makeId('fil');
  try {
    await setDoc(doc(db, 'files', id), {
      organizationId: DEFAULT_ORG_ID,
      requestId: (params.requestId || '').slice(0, 128),
      projectId: (params.projectId || '').slice(0, 128),
      taskId: (params.taskId || '').slice(0, 128),
      clientUid: (params.clientUid || '').slice(0, 128),
      fileName: params.fileName.slice(0, 220),
      mimeType: params.mimeType.slice(0, 120),
      sizeBytes: params.sizeBytes,
      category: params.category,
      storageKey: params.storageKey.slice(0, 260),
      uploadedByUid: params.actor.uid,
      uploadedByName: params.actor.displayName,
      clientVisible: params.clientVisible,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `files/${id}`);
  }

  await logActivity({
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    eventType: 'file_uploaded',
    entityType: 'file',
    entityId: id,
    summary: `Uploaded ${params.fileName} (${params.category})`,
  });

  return id;
}

// =========================================================================
// Demonstration Scenario Seeder (Explicit User Action — Guarded Once)
// =========================================================================
export async function seedDemonstrationScenario(actor: UserProfile): Promise<{
  requestId: string;
  referenceCode: string;
}> {
  const demoReqId = 'req_demo_vireleo_bizweb';
  const existing = await getDoc(doc(db, 'project_requests', demoReqId));
  if (existing.exists()) {
    const data = existing.data() as ProjectRequest;
    return { requestId: demoReqId, referenceCode: data.referenceCode };
  }

  // Create demo team members (visible in assignee pickers) and the exact Section 25 brief
  const batch = writeBatch(db);
  const demoRefCode = 'BRF-2026-DEMO01';

  // Seed 2 realistic agency staff profiles for task assignment demonstrations
  batch.set(doc(db, 'users', 'demo_pm_elena'), {
    uid: 'demo_pm_elena',
    displayName: 'Elena Rostova (Demo PM)',
    role: 'project_manager',
    status: 'active',
    organizationId: DEFAULT_ORG_ID,
    title: 'Senior Delivery Manager',
    avatarUrl: '/src/assets/images/avatar_pm_elena_1797321274662.jpg',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', 'demo_dev_marcus'), {
    uid: 'demo_dev_marcus',
    displayName: 'Marcus Chen (Demo Engineer)',
    role: 'team_member',
    status: 'active',
    organizationId: DEFAULT_ORG_ID,
    title: 'Full-Stack Software Engineer',
    avatarUrl: '/src/assets/images/avatar_dev_marcus_1797321274556.jpg',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'project_requests', demoReqId), {
    organizationId: DEFAULT_ORG_ID,
    referenceCode: demoRefCode,
    idempotencyKey: 'demo_vireleo_scenario_01',
    clientUid: actor.uid,
    clientName: 'Priya Nair (Demo Client)',
    clientEmail: 'priya.nair@meridiancare.example',
    clientPhone: '+91 98450 11220',
    companyName: 'Meridian Wellness & Advisory',
    industry: 'Healthcare & Professional Services',
    projectTitle: 'Professional Business Website with Booking & Admin Dashboard',
    projectCategory: 'Website',
    projectDescription:
      'I need a professional business website with service listings, appointment booking, WhatsApp enquiry, contact forms and an admin dashboard.',
    businessObjectives:
      'Increase qualified consultation bookings by 40%, reduce manual WhatsApp back-and-forth, and give our clinic operations team one place to manage services and incoming leads.',
    problemStatement:
      'Currently prospects cannot see structured service descriptions or real-time appointment slots, causing drop-offs and scattered enquiry tracking across phone calls and spreadsheets.',
    targetAudience: 'Local urban professionals and corporate wellness clients aged 25-55.',
    requiredFeatures:
      'Service listings with pricing & duration, online appointment booking calendar, one-click WhatsApp enquiry with service context, validated contact forms, and an authenticated admin dashboard.',
    optionalFeatures: 'Automated email appointment reminders and testimonials showcase.',
    integrations: 'WhatsApp Business Click-to-Chat, Google Calendar sync, SMTP email notifications.',
    technicalPreferences: 'Fast mobile-first web app with clean light-mode UI and strong SEO.',
    existingSystems: 'Google Workspace for team email and calendar.',
    constraints: 'Must launch initial MVP within 6 weeks with strict client privacy.',
    budgetRange: '$8,000 - $15,000',
    preferredDeadline: new Date(Date.now() + 42 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    urgency: 'Priority',
    additionalInfo: '[DEMO DATA] Sample client brief matching the VIRELEO demonstration scenario.',
    status: 'Submitted',
    briefVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'request_trackers', demoRefCode), {
    referenceCode: demoRefCode,
    requestId: demoReqId,
    projectTitle: 'Professional Business Website with Booking & Admin Dashboard',
    projectCategory: 'Website',
    status: 'Submitted',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'project_requests/req_demo_vireleo_bizweb');
  }

  await logActivity({
    actorUid: actor.uid,
    actorName: actor.displayName,
    actorRole: actor.role,
    eventType: 'demo_seeded',
    entityType: 'project_request',
    entityId: demoReqId,
    summary: `Loaded demonstration scenario ${demoRefCode} ("Professional Business Website with Booking & Admin Dashboard")`,
  });

  return { requestId: demoReqId, referenceCode: demoRefCode };
}
