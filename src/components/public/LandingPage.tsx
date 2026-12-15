import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  FileText,
  Kanban,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import type { UserProfile } from '../../types/domain.ts';

interface LandingPageProps {
  profile: UserProfile | null;
  authBusy: boolean;
  onStartProject: () => void;
  onTrackRequest: () => void;
  onSignIn: () => void;
  onOpenWorkspace: () => void;
}

const FAQ_ITEMS = [
  {
    q: 'Does the AI approve project scopes or commit to budgets automatically?',
    a: 'Never. BRIEFORA AI enforces a strict human-in-the-loop workflow. Every Gemini output is saved as an editable draft clearly marked for Project Manager review. Only authorized managers can approve a scope, lock a version, and convert it into a delivery project.',
  },
  {
    q: 'How are internal agency discussions kept separate from clients?',
    a: 'Role-Based Access Control and database security rules enforce strict isolation. Clients only see their own requests, approved scopes, client-visible milestones, published progress updates, and client-marked comments. Internal notes, draft risks, and team chatter remain invisible to clients.',
  },
  {
    q: 'Can prospective clients submit requirements without creating an account first?',
    a: 'Yes. Visitors can complete the 6-step Client Intake Wizard, upload PDF/DOCX/image references, and receive a unique BRF reference code immediately. They can track status updates using that reference code or sign in later with the same email to access the full Client Portal.',
  },
  {
    q: 'How is client-submitted brief text protected against prompt injection?',
    a: 'All Gemini API calls execute strictly on the server with input validation, rate limiting, and explicit untrusted-data delimiters so client prose is analyzed as structured input rather than executable instructions.',
  },
];

export function LandingPage({
  profile,
  authBusy,
  onStartProject,
  onTrackRequest,
  onSignIn,
  onOpenWorkspace,
}: LandingPageProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgError, setHeroImgError] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Bar Contract: 3 exact zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            BRIEFORA AI
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]">
            <a href="#workflow" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
            <a href="#analyst" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              AI Analyst
            </a>
            <a href="#security" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
            <button
              type="button"
              onClick={onTrackRequest}
              className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Track Request
            </button>
            {profile ? (
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="text-[#2563EB] hover:text-[#1D4ED8] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Workspace
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={authBusy}
                className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {authBusy ? 'Signing in...' : 'Sign In'}
              </button>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onStartProject}
              className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start a Project
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="pt-14 pb-16 lg:pt-20 lg:pb-24 border-b border-[#E2E8F0] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#2563EB] tracking-wide mb-3">
                Intelligent Client Brief-to-Delivery Workspace · VIRELEO Platform
              </p>
              <h1
                className="font-display font-bold text-[#0F172A] tracking-tight leading-[1.12] max-w-2xl"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.35rem)' }}
              >
                Transform Client Ideas Into Actionable Project Plans With AI.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-[#475569] leading-relaxed max-w-xl">
                Capture requirements, generate intelligent project scopes, manage your development
                team and deliver projects with complete transparency.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={onStartProject}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Start a Project
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#workflow"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#0F172A] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-lg transition-colors whitespace-nowrap"
                >
                  Explore Workflow
                </a>
                {!profile ? (
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={authBusy}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Agency & Client Sign In
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenWorkspace}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Enter {profile.role === 'client' ? 'Client Portal' : 'Agency Dashboard'}
                  </button>
                )}
              </div>

              <div className="mt-8 pt-6 border-t border-[#E2E8F0] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#64748B]">
                <span>Human-in-the-loop scope approval</span>
                <span aria-hidden="true">·</span>
                <span>5-role RBAC enforcement</span>
                <span aria-hidden="true">·</span>
                <span>Server-side Gemini analysis</span>
              </div>
            </div>

            {/* Interactive Workspace Preview Frame */}
            <div className="lg:col-span-6 flex flex-col">
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl overflow-hidden flex-1 flex flex-col">
                {/* Editorial Studio Banner */}
                <div className="relative h-44 sm:h-52 w-full bg-[#0F172A] overflow-hidden">
                  {!heroImgError ? (
                    <img
                      src="/src/assets/images/hero_workspace_editorial_1797321275985.jpg"
                      alt="BRIEFORA AI delivery workspace studio environment"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#0F172A] to-[#1E3A8A] flex items-center justify-center text-white text-sm font-medium">
                      BRIEFORA AI Studio Workspace
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/80 via-[#0F172A]/25 to-transparent flex items-end p-5">
                    <div>
                      <p className="text-xs text-[#BAE6FD] font-mono">BRF-2026-DEMO01 · In Review</p>
                      <p className="text-white font-display font-semibold text-base mt-0.5">
                        Meridian Wellness — Business Website & Booking Platform
                      </p>
                    </div>
                  </div>
                </div>

                {/* Structured Scope & Delivery Preview */}
                <div className="p-5 flex-1 flex flex-col justify-between bg-white">
                  <div className="flex items-center justify-between text-xs text-[#64748B] pb-3 border-b border-[#E2E8F0]">
                    <span className="font-medium text-[#0F172A]">AI-Generated Scope Draft</span>
                    <span className="text-[#D97706] font-medium">Human review required</span>
                  </div>

                  <div className="divide-y divide-[#F1F5F9] my-3">
                    <div className="py-2.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-[#0F172A]">Service Catalog & Booking Engine</p>
                        <p className="text-xs text-[#64748B]">Source: Client Requirement · Phase 2</p>
                      </div>
                      <span className="text-xs font-mono text-[#2563EB] shrink-0">Must</span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-[#0F172A]">WhatsApp Enquiry & Lead Routing</p>
                        <p className="text-xs text-[#64748B]">Source: Client Requirement · Phase 2</p>
                      </div>
                      <span className="text-xs font-mono text-[#2563EB] shrink-0">Must</span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-[#0F172A]">Role-Based Admin Dashboard & Audit Log</p>
                        <p className="text-xs text-[#64748B]">Source: AI Suggested · Phase 3</p>
                      </div>
                      <span className="text-xs font-mono text-[#0284C7] shrink-0">Should</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#E2E8F0] grid grid-cols-3 gap-4 text-center">
                    <div>
                      <p className="text-xs text-[#64748B]">Milestones</p>
                      <p className="text-base font-semibold font-mono tabular-nums text-[#0F172A]">3 Phases</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Kanban Tasks</p>
                      <p className="text-base font-semibold font-mono tabular-nums text-[#0F172A]">12 Tasks</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Risk Mitigations</p>
                      <p className="text-base font-semibold font-mono tabular-nums text-[#0F172A]">4 Flagged</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Operational Outcomes Strip */}
          <div className="mt-12 pt-10 border-t border-[#E2E8F0] grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#0F172A]">6-Step</p>
              <p className="text-sm text-[#475569] mt-1">Structured client brief intake with private file validation</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#0F172A]">100%</p>
              <p className="text-sm text-[#475569] mt-1">Schema-validated JSON outputs from Gemini with Zod checks</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#0F172A]">5 Roles</p>
              <p className="text-sm text-[#475569] mt-1">Visitor, Client, Team Member, Project Manager & Agency Admin</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#0F172A]">Zero Leak</p>
              <p className="text-sm text-[#475569] mt-1">Strict isolation between internal discussions and client portals</p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works — Human-in-the-Loop Lifecycle */}
      <section id="workflow" className="py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#2563EB] mb-2">End-to-End Agency Lifecycle</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
              From unstructured client enquiry to tracked delivery in one governed workflow.
            </h2>
            <p className="mt-3 text-base text-[#475569] leading-relaxed">
              Every stage enforces explicit human sign-off before engineering work begins—preventing scope creep, misaligned estimates, and unapproved commitments.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                num: '01.',
                title: 'Structured Client Intake',
                desc: 'Prospective clients complete a 6-step brief covering goals, features, constraints, timelines, and reference documents, receiving a unique BRF tracking code.',
              },
              {
                num: '02.',
                title: 'AI Brief Analyst Draft',
                desc: 'Server-side Gemini analyzes the brief into requirements, client vs. suggested tags, missing details, clarification questions, risks, and delivery phases.',
              },
              {
                num: '03.',
                title: 'Manager Review & Clarification',
                desc: 'Project Managers edit requirements, log internal notes, and send targeted clarification questions directly to the client portal.',
              },
              {
                num: '04.',
                title: 'Versioned Scope Approval',
                desc: 'Only an authorized Manager or Admin can approve the scope—recording approver identity, version number, and timestamp in the audit log.',
              },
              {
                num: '05.',
                title: 'Atomic Project & Kanban Creation',
                desc: 'One click converts the approved scope into a project with milestones and Kanban tasks, preventing duplicate project conversions.',
              },
              {
                num: '06.',
                title: 'Transparent Client Delivery Portal',
                desc: 'Developers drag tasks across Backlog to Done while Managers publish curated milestones and progress updates to the isolated Client Portal.',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <span className="font-mono text-sm font-semibold text-[#2563EB]">{step.num}</span>
                  <h3 className="font-display text-base font-semibold text-[#0F172A] mt-2">
                    {step.title}
                  </h3>
                  <p className="text-sm text-[#475569] mt-2 leading-relaxed">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Bento Grid */}
      <section id="analyst" className="py-16 lg:py-24 bg-white border-y border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#2563EB] mb-2">Core Platform Modules</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
              AI Business Analyst, Kanban Execution, and Client Portal unified.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Marquee Card: AI Brief Analyst */}
            <div className="lg:col-span-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-7">
              <div className="flex items-center gap-2.5 text-[#2563EB]">
                <Sparkles className="w-5 h-5" />
                <span className="text-sm font-semibold">Gemini AI Brief Analyst</span>
              </div>
              <h3 className="font-display text-xl font-bold text-[#0F172A] mt-3">
                Distinguishes stated client needs from inferred technical requirements.
              </h3>
              <p className="text-sm text-[#475569] mt-2 leading-relaxed max-w-2xl">
                Every analysis run persists provider metadata, model name, brief version, and execution status. If an upstream AI call fails, your original client brief stays safe with clean retry controls.
              </p>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-[#334155]">
                {[
                  'Functional & non-functional requirement tagging',
                  'Missing information & clarification question drafts',
                  'Risk & mitigation register for internal review',
                  'Phased milestones with task acceptance criteria',
                ].map((item) => (
                  <div key={item} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#16A34A] mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Project Management & Kanban */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-7">
              <div className="flex items-center gap-2.5 text-[#2563EB]">
                <Kanban className="w-5 h-5" />
                <span className="text-sm font-semibold">Kanban & Milestones</span>
              </div>
              <h3 className="font-display text-lg font-bold text-[#0F172A] mt-3">
                Real drag-and-drop delivery tracking.
              </h3>
              <p className="text-sm text-[#475569] mt-2 leading-relaxed">
                Five structured columns—Backlog, To Do, In Progress, In Review, and Done—with blocker reporting, acceptance criteria, and automated progress recalculation.
              </p>
            </div>

            {/* Client Collaboration Portal */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-7">
              <div className="flex items-center gap-2.5 text-[#0284C7]">
                <Users className="w-5 h-5" />
                <span className="text-sm font-semibold">Client Collaboration Portal</span>
              </div>
              <h3 className="font-display text-lg font-bold text-[#0F172A] mt-3">
                Clarity without exposing agency internals.
              </h3>
              <p className="text-sm text-[#475569] mt-2 leading-relaxed">
                Clients answer clarification questions, review approved scopes, track published milestones, download shared deliverables, and exchange messages in one clean portal.
              </p>
            </div>

            {/* Governance & Audit */}
            <div className="lg:col-span-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-7">
              <div className="flex items-center gap-2.5 text-[#0F172A]">
                <FileText className="w-5 h-5 text-[#2563EB]" />
                <span className="text-sm font-semibold">Private Documents & Immutable Audit Trail</span>
              </div>
              <h3 className="font-display text-lg font-bold text-[#0F172A] mt-3">
                Private file storage with magic-byte verification and short-lived signed links.
              </h3>
              <p className="text-sm text-[#475569] mt-2 leading-relaxed">
                PDF, DOCX, PNG, and JPG uploads are validated server-side and served exclusively through time-limited HMAC-signed URLs. Every approval, role change, status move, and published update is recorded with actor identity and timestamp.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Security & Privacy Section */}
      <section id="security" className="py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#2563EB] mb-2">
                <ShieldCheck className="w-4 h-4" />
                <span>Enterprise Security Architecture</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
                Backend-enforced permissions and strict tenant boundaries.
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#475569] leading-relaxed">
                Security rules live in the database and server middleware—not merely hidden UI buttons. Self-assigned privilege escalation is blocked at registration and update time.
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {[
                {
                  title: 'Zero-Trust Database Rules',
                  desc: 'Every collection enforces authentication, schema validation, owner/role checks, and strict field allowlists.',
                },
                {
                  title: 'Cross-Client Data Wall',
                  desc: 'Client A can never query, read, or download Client B’s briefs, projects, comments, or attached files.',
                },
                {
                  title: 'Prompt Injection Isolation',
                  desc: 'Client brief inputs are wrapped as untrusted data blocks with server-only Gemini keys and Zod output enforcement.',
                },
                {
                  title: 'PII Split-Collection Storage',
                  desc: 'Contact PII (emails, phone numbers) is stored in owner-and-admin-only subdocuments separate from public trackers.',
                },
              ].map((item) => (
                <div key={item.title} className="bg-white border border-[#E2E8F0] rounded-xl p-5">
                  <div className="flex items-center gap-2 text-[#0F172A] font-semibold text-sm">
                    <Lock className="w-4 h-4 text-[#2563EB] shrink-0" />
                    <span>{item.title}</span>
                  </div>
                  <p className="text-sm text-[#475569] mt-2 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="py-16 lg:py-20 bg-white border-t border-[#E2E8F0]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight text-center">
            Frequently Asked Questions
          </h2>
          <div className="mt-8 divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-semibold text-[#0F172A]">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#64748B] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2.5 text-sm text-[#475569] leading-relaxed">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Conversion CTA */}
      <section className="py-16 bg-[#0F172A] text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Ready to turn your next client brief into a structured delivery plan?
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#CBD5E1] max-w-2xl mx-auto">
            Submit a project brief as a client or sign in to the agency workspace to run the Gemini AI Brief Analyst and Kanban board.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={onStartProject}
              className="px-5 py-2.5 text-sm font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Start a Project
            </button>
            <button
              type="button"
              onClick={profile ? onOpenWorkspace : onSignIn}
              className="px-5 py-2.5 text-sm font-medium bg-white/10 hover:bg-white/15 text-white border border-white/15 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {profile ? 'Open Workspace' : 'Sign In with Google'}
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-[#E2E8F0] py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-[#0F172A] text-sm">BRIEFORA AI</span>
            <span aria-hidden="true">·</span>
            <span>Intelligent Client Brief-to-Delivery Workspace</span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={onStartProject} className="hover:text-[#0F172A] cursor-pointer">
              Submit Brief
            </button>
            <button type="button" onClick={onTrackRequest} className="hover:text-[#0F172A] cursor-pointer">
              Track Reference ID
            </button>
            <span>© {new Date().getFullYear()} VIRELEO</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
