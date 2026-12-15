import React, { useMemo, useState } from 'react';
import { Search, Sparkles, ArrowUpDown, Plus } from 'lucide-react';
import {
  REQUEST_STATUSES,
  type ProjectRequest,
  type RequestStatus,
} from '../../types/domain.ts';
import { formatFirestoreDate } from '../../lib/firestore-service.ts';
import { requestStatusColor } from '../../lib/utils.ts';

interface RequestsInboxProps {
  requests: ProjectRequest[];
  onSelectRequest: (req: ProjectRequest) => void;
  onStartNewBrief: () => void;
  onSeedDemo: () => void;
  seedingDemo: boolean;
}

const PAGE_SIZE = 10;

export function RequestsInbox({
  requests,
  onSelectRequest,
  onStartNewBrief,
  onSeedDemo,
  seedingDemo,
}: RequestsInboxProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | RequestStatus>('ALL');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = requests.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.projectTitle.toLowerCase().includes(q) ||
        r.companyName.toLowerCase().includes(q) ||
        r.clientName.toLowerCase().includes(q) ||
        r.referenceCode.toLowerCase().includes(q) ||
        r.projectCategory.toLowerCase().includes(q)
      );
    });
    return sortAsc ? [...list].reverse() : list;
  }, [requests, search, statusFilter, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
            Project Requests Inbox
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Review incoming client briefs, run Gemini AI analysis, and manage human scope approvals.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={seedingDemo}
            onClick={onSeedDemo}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {seedingDemo ? 'Loading...' : 'Load Demo Brief'}
          </button>
          <button
            type="button"
            onClick={onStartNewBrief}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Submit Brief
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by reference ID, project title, company, or client..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:outline-none focus:bg-white focus:border-[#2563EB]"
            />
          </div>
          <button
            type="button"
            onClick={() => setSortAsc((v) => !v)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#334155] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-lg whitespace-nowrap cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            {sortAsc ? 'Oldest First' : 'Newest First'}
          </button>
        </div>

        {/* Interactive Status Segmented Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(['ALL', ...REQUEST_STATUSES] as const).map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
                }`}
              >
                {st === 'ALL' ? `All (${requests.length})` : st}
              </button>
            );
          })}
        </div>
      </div>

      {/* Responsive Data Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        {pageItems.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-[#0F172A]">No matching project requests</p>
            <p className="text-xs text-[#64748B] mt-1">
              Adjust your search filter or submit a new client project brief.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="px-4 py-3 whitespace-nowrap">Ref ID</th>
                  <th className="px-4 py-3">Project & Client</th>
                  <th className="px-4 py-3 whitespace-nowrap">Category</th>
                  <th className="px-4 py-3 whitespace-nowrap">Urgency</th>
                  <th className="px-4 py-3 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 whitespace-nowrap text-right">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {pageItems.map((req) => (
                  <tr
                    key={req.id}
                    onClick={() => onSelectRequest(req)}
                    className="hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#2563EB] whitespace-nowrap">
                      {req.referenceCode}
                    </td>
                    <td className="px-4 py-3.5 max-w-md">
                      <p className="font-medium text-[#0F172A] truncate">{req.projectTitle}</p>
                      <p className="text-xs text-[#64748B] truncate mt-0.5">
                        {req.companyName} · {req.clientName}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#475569] whitespace-nowrap">
                      {req.projectCategory}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#475569] whitespace-nowrap">
                      {req.urgency}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className={`text-xs font-semibold ${requestStatusColor(req.status)}`}>
                        {req.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#64748B] font-mono tabular-nums text-right whitespace-nowrap">
                      {formatFirestoreDate(req.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#64748B]">
            <span className="font-mono tabular-nums">
              Page {currentPage} of {totalPages} ({filtered.length} requests)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 border border-[#E2E8F0] rounded-md text-[#0F172A] disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 border border-[#E2E8F0] rounded-md text-[#0F172A] disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
