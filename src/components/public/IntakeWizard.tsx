import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileUp,
  Sparkles,
  Trash2,
  Copy,
  Check,
} from 'lucide-react';
import {
  ClientIntakeSchema,
  PROJECT_CATEGORIES,
  REQUEST_URGENCIES,
  type ClientIntakeInput,
} from '../../types/domain.ts';
import { makeId, submitProjectRequest } from '../../lib/firestore-service.ts';
import { formatBytes } from '../../lib/utils.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useFeedback } from '../ui/ToastAndConfirm.tsx';
import { auth } from '../../lib/firebase.ts';

interface IntakeWizardProps {
  onBack: () => void;
  onTrackCode: (code: string) => void;
  onOpenPortal: () => void;
}

interface UploadedDraftFile {
  storageKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

const STEPS = [
  { id: 1, label: 'Client Info' },
  { id: 2, label: 'Project Details' },
  { id: 3, label: 'Requirements' },
  { id: 4, label: 'Budget & Timeline' },
  { id: 5, label: 'Documents' },
  { id: 6, label: 'Review & Submit' },
];

const INITIAL_FORM: ClientIntakeInput = {
  clientName: '',
  clientEmail: '',
  clientPhone: '',
  companyName: '',
  industry: '',
  projectTitle: '',
  projectCategory: 'Website',
  projectDescription: '',
  businessObjectives: '',
  problemStatement: '',
  targetAudience: '',
  requiredFeatures: '',
  optionalFeatures: '',
  integrations: '',
  technicalPreferences: '',
  existingSystems: '',
  constraints: '',
  budgetRange: '',
  preferredDeadline: '',
  urgency: 'Standard',
  additionalInfo: '',
};

export function IntakeWizard({ onBack, onTrackCode, onOpenPortal }: IntakeWizardProps) {
  const { firebaseUser, profile, privateContact } = useAuth();
  const { toast } = useFeedback();

  const [step, setStep] = useState(1);
  const [form, setForm] = useState<ClientIntakeInput>(() => ({
    ...INITIAL_FORM,
    clientName: profile?.displayName || '',
    clientEmail: privateContact?.email || firebaseUser?.email || '',
    clientPhone: privateContact?.phone || '',
    companyName: privateContact?.companyName || '',
    industry: privateContact?.industry || '',
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<UploadedDraftFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey] = useState(() => makeId('idem'));
  const [submittedResult, setSubmittedResult] = useState<{
    requestId: string;
    referenceCode: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const updateField = <K extends keyof ClientIntakeInput>(key: K, value: ClientIntakeInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const fillSampleScenario = () => {
    setForm((prev) => ({
      ...prev,
      clientName: prev.clientName || 'Priya Nair',
      clientEmail: prev.clientEmail || firebaseUser?.email || 'priya.nair@meridiancare.example',
      clientPhone: prev.clientPhone || '+91 98450 11220',
      companyName: 'Meridian Wellness & Advisory',
      industry: 'Healthcare & Professional Services',
      projectTitle: 'Professional Business Website with Booking & Admin Dashboard',
      projectCategory: 'Website',
      projectDescription:
        'I need a professional business website with service listings, appointment booking, WhatsApp enquiry, contact forms and an admin dashboard.',
      businessObjectives:
        'Convert local web visitors into booked consultations, streamline WhatsApp enquiries, and manage services and appointment requests from a single admin dashboard.',
      problemStatement:
        'Prospective clients currently struggle to browse available services or pick consultation times online, resulting in missed leads and manual phone scheduling.',
      targetAudience: 'Working professionals and local families looking for wellness consultations.',
      requiredFeatures:
        'Service listings with pricing/duration, online appointment booking calendar, WhatsApp enquiry integration, validated contact forms, and an admin dashboard.',
      optionalFeatures: 'Automated booking confirmation emails and customer testimonials section.',
      integrations: 'WhatsApp Business Click-to-Chat, Google Calendar, Email SMTP notifications.',
      technicalPreferences: 'Responsive light-mode modern web application with strong SEO and fast load times.',
      existingSystems: 'Google Workspace for team calendar and email.',
      constraints: 'Initial MVP launch targeted within 6 weeks.',
      budgetRange: '$8,000 - $15,000',
      preferredDeadline: new Date(Date.now() + 42 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      urgency: 'Priority',
      additionalInfo: 'Prepared for end-to-end BRIEFORA AI brief-to-delivery evaluation.',
    }));
    toast('Loaded VIRELEO demonstration brief', 'info');
  };

  const validateCurrentStep = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (step === 1) {
      if (form.clientName.trim().length < 2) newErrors.clientName = 'Full name is required (min 2 chars).';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.clientEmail.trim())) {
        newErrors.clientEmail = 'Enter a valid email address.';
      }
      if (form.companyName.trim().length < 1) newErrors.companyName = 'Company name is required.';
    } else if (step === 2) {
      if (form.projectTitle.trim().length < 3) newErrors.projectTitle = 'Project title is required (min 3 chars).';
      if (form.projectDescription.trim().length < 10) {
        newErrors.projectDescription = 'Please describe your project (at least 10 characters).';
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const allowed = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/png',
      'image/jpeg',
    ];
    if (!allowed.includes(file.type)) {
      toast('Unsupported file type', 'error', 'Allowed formats: PDF, DOCX, PNG, JPG.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast('File too large', 'error', 'Maximum allowed file size is 10 MB.');
      return;
    }

    setUploading(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth.currentUser) {
        const token = await auth.currentUser.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch('/api/files/upload', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          base64Data,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Upload failed.');
      }
      setFiles((prev) => [...prev, json as UploadedDraftFile]);
      toast(`Uploaded ${file.name}`, 'success');
    } catch (err) {
      toast('Upload failed', 'error', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (submitting || submittedResult) return;
    const parsed = ClientIntakeSchema.safeParse(form);
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      const mapped: Record<string, string> = {};
      Object.entries(flat).forEach(([k, v]) => {
        if (v && v[0]) mapped[k] = v[0];
      });
      setErrors(mapped);
      toast('Please complete required fields before submitting', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitProjectRequest({
        input: parsed.data,
        idempotencyKey,
        clientUid: firebaseUser?.uid || '',
        uploadedFiles: files,
      });
      setSubmittedResult(result);
      toast('Project brief submitted successfully', 'success', `Reference ID: ${result.referenceCode}`);
    } catch (err) {
      toast(
        'Submission failed',
        'error',
        err instanceof Error ? err.message : 'Please verify your inputs and retry.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const copyRefCode = async () => {
    if (!submittedResult) return;
    try {
      await navigator.clipboard.writeText(submittedResult.referenceCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in iframe
    }
  };

  if (submittedResult) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] py-12 px-4 sm:px-6">
        <div className="max-w-2xl mx-auto bg-white border border-[#E2E8F0] rounded-xl p-8">
          <div className="w-11 h-11 rounded-lg bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A] mt-4">
            Project Brief Received
          </h1>
          <p className="text-sm text-[#475569] mt-2 leading-relaxed">
            Your requirements have been securely stored for agency review. Save your unique reference
            ID below to track progress at any time.
          </p>

          <div className="mt-6 p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#64748B]">Unique Reference ID</p>
              <p className="font-mono text-xl font-bold text-[#0F172A] mt-0.5 tabular-nums">
                {submittedResult.referenceCode}
              </p>
            </div>
            <button
              type="button"
              onClick={copyRefCode}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E2E8F0] hover:bg-[#F1F5F9] rounded-lg cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy ID'}
            </button>
          </div>

          <div className="mt-6 space-y-2.5 text-sm text-[#334155]">
            <p className="font-semibold text-[#0F172A]">What happens next?</p>
            <p>1. An Agency Project Manager runs the Gemini AI Brief Analyst on your requirements.</p>
            <p>2. Any missing details are sent to you as clarification questions.</p>
            <p>3. Once approved by a human manager, milestones and tasks launch in your Client Portal.</p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onTrackCode(submittedResult.referenceCode)}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer"
            >
              Track Request Status
            </button>
            {profile && (
              <button
                type="button"
                onClick={onOpenPortal}
                className="px-4 py-2.5 text-sm font-medium text-[#0F172A] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-lg transition-colors cursor-pointer"
              >
                Open Workspace
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2.5 text-sm font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              Return Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-16">
      {/* Header */}
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <span className="text-[#CBD5E1]">/</span>
            <span className="font-display font-bold text-[#0F172A] truncate">
              BRIEFORA AI · Project Intake
            </span>
          </div>
          <button
            type="button"
            onClick={fillSampleScenario}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Fill Sample Brief
          </button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 mt-8">
        {/* Stepper */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-6">
          {STEPS.map((s) => {
            const active = step === s.id;
            const done = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => s.id < step && setStep(s.id)}
                className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                  active
                    ? 'bg-white border-[#2563EB] text-[#0F172A] font-semibold'
                    : done
                      ? 'bg-white border-[#E2E8F0] text-[#16A34A] cursor-pointer'
                      : 'bg-[#F1F5F9]/60 border-transparent text-[#64748B]'
                }`}
              >
                <span className="font-mono block text-[11px] opacity-75">Step 0{s.id}</span>
                <span className="truncate block mt-0.5">{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* Form Surface */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0F172A]">
                  1. Client Information
                </h2>
                <p className="text-sm text-[#64748B] mt-1">
                  Provide your primary contact details so our Project Managers can share scope updates.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={form.clientName}
                    onChange={(e) => updateField('clientName', e.target.value)}
                    placeholder="e.g. Priya Nair"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                  {errors.clientName && <p className="text-xs text-[#DC2626] mt-1">{errors.clientName}</p>}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Work Email *
                  </label>
                  <input
                    type="email"
                    value={form.clientEmail}
                    onChange={(e) => updateField('clientEmail', e.target.value)}
                    placeholder="priya@company.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                  {errors.clientEmail && <p className="text-xs text-[#DC2626] mt-1">{errors.clientEmail}</p>}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={form.clientPhone}
                    onChange={(e) => updateField('clientPhone', e.target.value)}
                    placeholder="+1 (555) 234-5678"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Company / Organization *
                  </label>
                  <input
                    type="text"
                    value={form.companyName}
                    onChange={(e) => updateField('companyName', e.target.value)}
                    placeholder="Meridian Wellness & Advisory"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                  {errors.companyName && <p className="text-xs text-[#DC2626] mt-1">{errors.companyName}</p>}
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Business Industry
                  </label>
                  <input
                    type="text"
                    value={form.industry}
                    onChange={(e) => updateField('industry', e.target.value)}
                    placeholder="e.g. Healthcare, Fintech, Retail, B2B SaaS"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0F172A]">
                  2. Project Overview & Goals
                </h2>
                <p className="text-sm text-[#64748B] mt-1">
                  Describe what you are building in plain language—our AI Brief Analyst will structure it.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Project Title *
                  </label>
                  <input
                    type="text"
                    value={form.projectTitle}
                    onChange={(e) => updateField('projectTitle', e.target.value)}
                    placeholder="e.g. Customer Booking Website & Admin Dashboard"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                  {errors.projectTitle && <p className="text-xs text-[#DC2626] mt-1">{errors.projectTitle}</p>}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Project Category *
                  </label>
                  <select
                    value={form.projectCategory}
                    onChange={(e) =>
                      updateField('projectCategory', e.target.value as ClientIntakeInput['projectCategory'])
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  >
                    {PROJECT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Project Description *
                </label>
                <textarea
                  rows={4}
                  value={form.projectDescription}
                  onChange={(e) => updateField('projectDescription', e.target.value)}
                  placeholder="Describe the core product, user journeys, and desired outcomes..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                />
                {errors.projectDescription && (
                  <p className="text-xs text-[#DC2626] mt-1">{errors.projectDescription}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Business Objectives
                  </label>
                  <textarea
                    rows={3}
                    value={form.businessObjectives}
                    onChange={(e) => updateField('businessObjectives', e.target.value)}
                    placeholder="What measurable outcomes define success?"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Problem Statement
                  </label>
                  <textarea
                    rows={3}
                    value={form.problemStatement}
                    onChange={(e) => updateField('problemStatement', e.target.value)}
                    placeholder="What bottlenecks or gaps exist today?"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Target Audience
                </label>
                <input
                  type="text"
                  value={form.targetAudience}
                  onChange={(e) => updateField('targetAudience', e.target.value)}
                  placeholder="e.g. Local business owners, enterprise operations managers, consumers"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0F172A]">
                  3. Functional & Technical Requirements
                </h2>
                <p className="text-sm text-[#64748B] mt-1">
                  Separate must-have capabilities from nice-to-have additions and technical constraints.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Required Features (Must-Have)
                  </label>
                  <textarea
                    rows={4}
                    value={form.requiredFeatures}
                    onChange={(e) => updateField('requiredFeatures', e.target.value)}
                    placeholder="List essential screens, workflows, or dashboards..."
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Optional Features (Nice-to-Have)
                  </label>
                  <textarea
                    rows={4}
                    value={form.optionalFeatures}
                    onChange={(e) => updateField('optionalFeatures', e.target.value)}
                    placeholder="Future phase ideas or secondary enhancements..."
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Integrations
                  </label>
                  <input
                    type="text"
                    value={form.integrations}
                    onChange={(e) => updateField('integrations', e.target.value)}
                    placeholder="e.g. WhatsApp, Stripe, Google Calendar, HubSpot"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Technical Preferences
                  </label>
                  <input
                    type="text"
                    value={form.technicalPreferences}
                    onChange={(e) => updateField('technicalPreferences', e.target.value)}
                    placeholder="e.g. Mobile-first responsive, SEO, WCAG accessibility"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Existing Systems
                  </label>
                  <input
                    type="text"
                    value={form.existingSystems}
                    onChange={(e) => updateField('existingSystems', e.target.value)}
                    placeholder="Current website, CRM, or spreadsheets in use"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Project Constraints
                  </label>
                  <input
                    type="text"
                    value={form.constraints}
                    onChange={(e) => updateField('constraints', e.target.value)}
                    placeholder="Compliance rules, launch windows, or legacy dependencies"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0F172A]">
                  4. Budget & Timeline Expectations
                </h2>
                <p className="text-sm text-[#64748B] mt-1">
                  All estimates and schedules are reviewed and confirmed by a human Project Manager.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Optional Budget Range
                  </label>
                  <input
                    type="text"
                    value={form.budgetRange}
                    onChange={(e) => updateField('budgetRange', e.target.value)}
                    placeholder="e.g. $8,000 - $15,000"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Preferred Target Date
                  </label>
                  <input
                    type="date"
                    value={form.preferredDeadline}
                    onChange={(e) => updateField('preferredDeadline', e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Project Urgency
                  </label>
                  <select
                    value={form.urgency}
                    onChange={(e) =>
                      updateField('urgency', e.target.value as ClientIntakeInput['urgency'])
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  >
                    {REQUEST_URGENCIES.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Additional Information
                </label>
                <textarea
                  rows={4}
                  value={form.additionalInfo}
                  onChange={(e) => updateField('additionalInfo', e.target.value)}
                  placeholder="Share reference URLs, stakeholder notes, or launch context..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                />
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0F172A]">
                  5. Reference Documents (Optional)
                </h2>
                <p className="text-sm text-[#64748B] mt-1">
                  Upload wireframes, RFPs, or brand assets (PDF, DOCX, PNG, JPG · Max 10 MB each). Files are stored privately and validated on the server.
                </p>
              </div>

              <label className="block border-2 border-dashed border-[#CBD5E1] hover:border-[#2563EB] rounded-xl p-8 text-center cursor-pointer transition-colors bg-[#F8FAFC]">
                <FileUp className="w-8 h-8 text-[#2563EB] mx-auto" />
                <p className="text-sm font-medium text-[#0F172A] mt-3">
                  {uploading ? 'Validating & uploading securely...' : 'Click to upload a reference file'}
                </p>
                <p className="text-xs text-[#64748B] mt-1">PDF, DOCX, PNG, or JPG up to 10 MB</p>
                <input
                  type="file"
                  accept=".pdf,.docx,.png,.jpg,.jpeg"
                  disabled={uploading}
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              {files.length > 0 && (
                <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                  {files.map((f) => (
                    <div key={f.storageKey} className="px-4 py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#0F172A] truncate">{f.fileName}</p>
                        <p className="text-xs text-[#64748B] font-mono">
                          {formatBytes(f.sizeBytes)} · Verified private upload
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((x) => x.storageKey !== f.storageKey))}
                        className="text-[#64748B] hover:text-[#DC2626] p-1.5 cursor-pointer"
                        aria-label={`Remove ${f.fileName}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 6 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0F172A]">
                  6. Review & Submit Project Brief
                </h2>
                <p className="text-sm text-[#64748B] mt-1">
                  Verify all entered details before saving your request. You can jump back to edit any section.
                </p>
              </div>

              <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                <div className="p-4 flex items-start justify-between gap-4">
                  <div className="text-sm">
                    <p className="font-semibold text-[#0F172A]">Client Details</p>
                    <p className="text-[#475569] mt-1">
                      {form.clientName} · {form.clientEmail}
                      {form.clientPhone ? ` · ${form.clientPhone}` : ''}
                    </p>
                    <p className="text-[#64748B] text-xs mt-0.5">
                      {form.companyName}
                      {form.industry ? ` · ${form.industry}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                </div>

                <div className="p-4 flex items-start justify-between gap-4">
                  <div className="text-sm">
                    <p className="font-semibold text-[#0F172A]">
                      {form.projectTitle} <span className="text-[#64748B] font-normal">({form.projectCategory})</span>
                    </p>
                    <p className="text-[#475569] mt-1 leading-relaxed">{form.projectDescription}</p>
                    {form.businessObjectives && (
                      <p className="text-xs text-[#64748B] mt-1.5">
                        Objectives: {form.businessObjectives}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                </div>

                <div className="p-4 flex items-start justify-between gap-4">
                  <div className="text-sm">
                    <p className="font-semibold text-[#0F172A]">Requirements & Scope Context</p>
                    <p className="text-[#475569] mt-1">
                      {form.requiredFeatures || 'No specific features listed yet.'}
                    </p>
                    {form.integrations && (
                      <p className="text-xs text-[#64748B] mt-1">Integrations: {form.integrations}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                </div>

                <div className="p-4 flex items-start justify-between gap-4">
                  <div className="text-sm">
                    <p className="font-semibold text-[#0F172A]">Budget, Timeline & Files</p>
                    <p className="text-[#475569] mt-1">
                      Urgency: {form.urgency}
                      {form.budgetRange ? ` · Budget: ${form.budgetRange}` : ''}
                      {form.preferredDeadline ? ` · Target: ${form.preferredDeadline}` : ''}
                    </p>
                    <p className="text-xs text-[#64748B] mt-1">
                      Attached documents: {files.length}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(4)}
                    className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="mt-8 pt-6 border-t border-[#E2E8F0] flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => (step === 1 ? onBack() : setStep((s) => s - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-lg transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              {step === 1 ? 'Cancel' : 'Previous'}
            </button>

            {step < 6 ? (
              <button
                type="button"
                onClick={() => {
                  if (validateCurrentStep()) setStep((s) => s + 1);
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {submitting ? 'Submitting Brief...' : 'Submit Project Request'}
                <CheckCircle2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
