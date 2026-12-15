import React, { useState, useEffect } from 'react';
import { Search, X, CheckCircle2, Clock } from 'lucide-react';
import { formatFirestoreDateTime, lookupRequestTracker } from '../../lib/firestore-service.ts';
import { requestStatusColor } from '../../lib/utils.ts';
import type { RequestTracker } from '../../types/domain.ts';

interface RequestTrackerModalProps {
  open: boolean;
  initialCode?: string;
  onClose: () => void;
}

const LIFECYCLE_STAGES = [
  'Submitted',
  'In Review',
  'Approved',
  'Converted',
] as const;

export function RequestTrackerModal({ open, initialCode = '', onClose }: RequestTrackerModalProps) {
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RequestTracker | null>(null);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    if (initialCode) {
      setCode(initialCode);
      void performLookup(initialCode);
    }
  }, [initialCode]);

  const performLookup = async (raw: string) => {
    const clean = raw.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setSearched(true);
    try {
      const tracker = await lookupRequestTracker(clean);
      setResult(tracker);
    } catch {
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  const activeStageIndex = result
    ? result.status === 'Converted'
      ? 3
      : result.status === 'Approved'
        ? 2
        : result.status === 'Submitted'
          ? 0
          : 1
    : -1;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-[#E2E8F0] rounded-xl max-w-lg w-full p-6 shadow-xl">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">Track Project Request</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Enter your unique reference ID (e.g. BRF-2026-DEMO01) to view live review status.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#64748B] hover:text-[#0F172A] p-1 cursor-pointer"
            aria-label="Close tracker"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void performLookup(code);
          }}
          className="mt-5 flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="BRF-2026-XXXXXX"
              className="w-full pl-9 pr-3 py-2.5 text-sm font-mono bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !code.trim()}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {loading ? 'Checking...' : 'Check Status'}
          </button>
        </form>

        {searched && !loading && !result && (
          <div className="mt-5 p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm text-[#475569]">
            No request matched <span className="font-mono font-semibold">{code}</span>. Verify the reference ID from your confirmation screen.
          </div>
        )}

        {result && (
          <div className="mt-5 p-5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-xs text-[#64748B]">{result.referenceCode}</p>
                <h3 className="font-display text-base font-bold text-[#0F172A] mt-0.5">
                  {result.projectTitle}
                </h3>
                <p className="text-xs text-[#64748B] mt-1">
                  {result.projectCategory} · Updated {formatFirestoreDateTime(result.updatedAt)}
                </p>
              </div>
              <span className={`text-xs font-semibold shrink-0 ${requestStatusColor(result.status)}`}>
                {result.status}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-4 gap-2 pt-4 border-t border-[#E2E8F0]">
              {LIFECYCLE_STAGES.map((stage, idx) => {
                const completed = idx <= activeStageIndex;
                return (
                  <div key={stage} className="text-center">
                    <div
                      className={`w-6 h-6 rounded-full mx-auto flex items-center justify-center ${
                        completed ? 'bg-[#2563EB] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      {completed ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <p
                      className={`text-[11px] mt-1.5 ${
                        completed ? 'font-semibold text-[#0F172A]' : 'text-[#64748B]'
                      }`}
                    >
                      {stage}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
