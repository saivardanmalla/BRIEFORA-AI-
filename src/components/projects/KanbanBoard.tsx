import React, { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  AlertOctagon,
  Calendar,
  Plus,
  Search,
  User,
  X,
  CheckSquare,
  Trash2,
} from 'lucide-react';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type Milestone,
  type Project,
  type Task,
  type TaskPriority,
  type TaskStatus,
  type UserProfile,
} from '../../types/domain.ts';
import {
  createTask,
  deleteTask,
  recalculateProjectProgress,
  updateTask,
} from '../../lib/firestore-service.ts';
import { isOverdue, priorityColor } from '../../lib/utils.ts';
import { useFeedback } from '../ui/ToastAndConfirm.tsx';

interface KanbanBoardProps {
  project: Project;
  tasks: Task[];
  milestones: Milestone[];
  profile: UserProfile;
  assignableMembers: UserProfile[];
  onTasksChanged: () => Promise<void>;
}

function KanbanColumn({
  status,
  count,
  children,
}: {
  status: TaskStatus;
  count: number;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col min-w-[265px] w-full bg-[#F8FAFC] border rounded-xl p-3 transition-colors ${
        isOver ? 'border-[#2563EB] bg-[#EFF6FF]/50' : 'border-[#E2E8F0]'
      }`}
    >
      <div className="flex items-center justify-between px-1 pb-2.5 mb-2 border-b border-[#E2E8F0]">
        <span className="text-xs font-semibold text-[#0F172A]">{status}</span>
        <span className="font-mono text-xs tabular-nums text-[#64748B]">{count}</span>
      </div>
      <div className="space-y-2.5 flex-1 min-h-[120px]">{children}</div>
    </div>
  );
}

function DraggableTaskCard({
  task,
  milestoneTitle,
  onClick,
}: {
  task: Task;
  milestoneTitle?: string;
  onClick: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
  });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  const late = isOverdue(task.dueDate, task.status);

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={onClick}
      className={`bg-white border border-[#E2E8F0] hover:border-[#94A3B8] rounded-lg p-3.5 cursor-grab active:cursor-grabbing transition-colors select-none ${
        isDragging ? 'opacity-40' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className={priorityColor(task.priority)}>{task.priority}</span>
        {task.isBlocked && (
          <span className="inline-flex items-center gap-1 text-[#DC2626] font-semibold">
            <AlertOctagon className="w-3 h-3" />
            Blocked
          </span>
        )}
      </div>
      <p className="text-sm font-medium text-[#0F172A] mt-1.5 leading-snug">{task.title}</p>
      {milestoneTitle && (
        <p className="text-[11px] text-[#64748B] mt-1 truncate">{milestoneTitle}</p>
      )}
      <div className="mt-3 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
        <span className="inline-flex items-center gap-1 truncate">
          <User className="w-3 h-3 shrink-0" />
          <span className="truncate">{task.assigneeName || 'Unassigned'}</span>
        </span>
        {task.dueDate && (
          <span
            className={`inline-flex items-center gap-1 font-mono tabular-nums shrink-0 ${
              late ? 'text-[#DC2626] font-semibold' : ''
            }`}
          >
            <Calendar className="w-3 h-3" />
            {task.dueDate.slice(5)}
          </span>
        )}
      </div>
    </div>
  );
}

export function KanbanBoard({
  project,
  tasks,
  milestones,
  profile,
  assignableMembers,
  onTasksChanged,
}: KanbanBoardProps) {
  const { toast, confirm } = useFeedback();
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TaskPriority>('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL');
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Create form state
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newMilestoneId, setNewMilestoneId] = useState(milestones[0]?.id || '');
  const [newAssigneeUid, setNewAssigneeUid] = useState('');
  const [newPriority, setNewPriority] = useState<TaskPriority>('Medium');
  const [newDueDate, setNewDueDate] = useState('');
  const [newCriteriaText, setNewCriteriaText] = useState('');
  const [newClientVisible, setNewClientVisible] = useState(true);
  const [saving, setSaving] = useState(false);

  const canManage = profile.role === 'agency_admin' || profile.role === 'project_manager';

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor)
  );

  const milestoneMap = useMemo(() => {
    const m = new Map<string, string>();
    milestones.forEach((ms) => m.set(ms.id, ms.title));
    return m;
  }, [milestones]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (assigneeFilter !== 'ALL' && (t.assigneeUid || '') !== assigneeFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q) ||
        (t.assigneeName || '').toLowerCase().includes(q)
      );
    });
  }, [tasks, search, priorityFilter, assigneeFilter]);

  const activeTask = useMemo(
    () => tasks.find((t) => t.id === activeDragId) || null,
    [tasks, activeDragId]
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over) return;

    const taskId = String(active.id);
    const targetStatus = String(over.id) as TaskStatus;
    if (!TASK_STATUSES.includes(targetStatus)) return;

    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === targetStatus) return;

    try {
      await updateTask(project.id, task.id, profile, { status: targetStatus }, task.title);
      const updatedList = tasks.map((t) => (t.id === task.id ? { ...t, status: targetStatus } : t));
      await recalculateProjectProgress(project.id, updatedList, milestones);
      await onTasksChanged();
      toast(`Moved "${task.title}" to ${targetStatus}`, 'success');
    } catch (err) {
      toast('Status update blocked', 'error', err instanceof Error ? err.message : 'Check permissions.');
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !newTitle.trim()) return;
    setSaving(true);
    try {
      const assignee = assignableMembers.find((m) => m.uid === newAssigneeUid);
      await createTask(project.id, profile, {
        milestoneId: newMilestoneId,
        title: newTitle,
        description: newDesc,
        assigneeUid: assignee?.uid || '',
        assigneeName: assignee?.displayName || 'Unassigned',
        priority: newPriority,
        status: 'Backlog',
        dueDate: newDueDate,
        acceptanceCriteria: newCriteriaText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        clientVisible: newClientVisible,
        orderIndex: tasks.length,
      });
      setCreateOpen(false);
      setNewTitle('');
      setNewDesc('');
      setNewCriteriaText('');
      await onTasksChanged();
      toast('Task created on Kanban board', 'success');
    } catch (err) {
      toast('Could not create task', 'error', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTaskModal = async () => {
    if (!selectedTask) return;
    setSaving(true);
    try {
      const assignee = assignableMembers.find((m) => m.uid === selectedTask.assigneeUid);
      await updateTask(
        project.id,
        selectedTask.id,
        profile,
        {
          title: selectedTask.title,
          description: selectedTask.description || '',
          milestoneId: selectedTask.milestoneId || '',
          assigneeUid: selectedTask.assigneeUid || '',
          assigneeName: assignee?.displayName || selectedTask.assigneeName || 'Unassigned',
          priority: selectedTask.priority,
          status: selectedTask.status,
          dueDate: selectedTask.dueDate || '',
          isBlocked: selectedTask.isBlocked,
          blockerNote: selectedTask.blockerNote || '',
          clientVisible: selectedTask.clientVisible,
        },
        selectedTask.title
      );
      const updatedList = tasks.map((t) => (t.id === selectedTask.id ? selectedTask : t));
      await recalculateProjectProgress(project.id, updatedList, milestones);
      setSelectedTask(null);
      await onTasksChanged();
      toast('Task updated and persisted', 'success');
    } catch (err) {
      toast('Update failed', 'error', err instanceof Error ? err.message : 'Check permissions.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTask = async (task: Task) => {
    if (!canManage) return;
    const ok = await confirm({
      title: 'Delete Task?',
      description: `Remove "${task.title}" permanently from this project board?`,
      confirmLabel: 'Delete Task',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteTask(project.id, task.id);
      setSelectedTask(null);
      await onTasksChanged();
      toast('Task deleted', 'info');
    } catch (err) {
      toast('Delete failed', 'error', err instanceof Error ? err.message : 'Try again.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter tasks..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:bg-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | TaskPriority)}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] rounded-lg text-[#334155]"
          >
            <option value="ALL">All Priorities</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] rounded-lg text-[#334155]"
          >
            <option value="ALL">All Assignees</option>
            {assignableMembers.map((m) => (
              <option key={m.uid} value={m.uid}>
                {m.displayName}
              </option>
            ))}
          </select>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Task
          </button>
        )}
      </div>

      {/* 5-Column Drag-and-Drop Board */}
      <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3.5 overflow-x-auto pb-2">
          {TASK_STATUSES.map((colStatus) => {
            const colTasks = filteredTasks.filter((t) => t.status === colStatus);
            return (
              <KanbanColumn key={colStatus} status={colStatus} count={colTasks.length}>
                {colTasks.map((t) => (
                  <DraggableTaskCard
                    key={t.id}
                    task={t}
                    milestoneTitle={t.milestoneId ? milestoneMap.get(t.milestoneId) : undefined}
                    onClick={() => setSelectedTask(t)}
                  />
                ))}
              </KanbanColumn>
            );
          })}
        </div>

        <DragOverlay>
          {activeTask ? (
            <div className="bg-white border border-[#2563EB] rounded-lg p-3.5 shadow-xl w-64">
              <p className="text-xs font-semibold text-[#2563EB]">{activeTask.priority}</p>
              <p className="text-sm font-medium text-[#0F172A] mt-1">{activeTask.title}</p>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Task Detail / Edit Modal */}
      {selectedTask && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E2E8F0] rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-[#64748B]">Task Details · {project.name}</p>
                <h3 className="font-display text-lg font-bold text-[#0F172A] mt-0.5">
                  {selectedTask.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTask(null)}
                className="text-[#64748B] hover:text-[#0F172A] p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Status</label>
                <select
                  value={selectedTask.status}
                  onChange={(e) =>
                    setSelectedTask({ ...selectedTask, status: e.target.value as TaskStatus })
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg"
                >
                  {TASK_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Priority</label>
                <select
                  disabled={!canManage}
                  value={selectedTask.priority}
                  onChange={(e) =>
                    setSelectedTask({ ...selectedTask, priority: e.target.value as TaskPriority })
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg disabled:bg-[#F8FAFC]"
                >
                  {TASK_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Assigned Team Member
                </label>
                <select
                  disabled={!canManage}
                  value={selectedTask.assigneeUid || ''}
                  onChange={(e) => {
                    const member = assignableMembers.find((m) => m.uid === e.target.value);
                    setSelectedTask({
                      ...selectedTask,
                      assigneeUid: e.target.value,
                      assigneeName: member?.displayName || 'Unassigned',
                    });
                  }}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg disabled:bg-[#F8FAFC]"
                >
                  <option value="">Unassigned</option>
                  {assignableMembers.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName} ({m.role.replace('_', ' ')})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Due Date</label>
                <input
                  type="date"
                  disabled={!canManage}
                  value={selectedTask.dueDate || ''}
                  onChange={(e) => setSelectedTask({ ...selectedTask, dueDate: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg disabled:bg-[#F8FAFC]"
                />
              </div>
            </div>

            {canManage && (
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Title</label>
                <input
                  type="text"
                  value={selectedTask.title}
                  onChange={(e) => setSelectedTask({ ...selectedTask, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Description</label>
              <textarea
                rows={3}
                disabled={!canManage}
                value={selectedTask.description || ''}
                onChange={(e) => setSelectedTask({ ...selectedTask, description: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg disabled:bg-[#F8FAFC]"
              />
            </div>

            {selectedTask.acceptanceCriteria && selectedTask.acceptanceCriteria.length > 0 && (
              <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                <p className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5 mb-2">
                  <CheckSquare className="w-3.5 h-3.5 text-[#2563EB]" />
                  Acceptance Criteria
                </p>
                <ul className="space-y-1 text-xs text-[#475569] list-disc list-inside">
                  {selectedTask.acceptanceCriteria.map((ac, idx) => (
                    <li key={idx}>{ac}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Blocker Reporting (Allowed for both Team Members & Managers) */}
            <div className="p-3.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#92400E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedTask.isBlocked}
                  onChange={(e) =>
                    setSelectedTask({ ...selectedTask, isBlocked: e.target.checked })
                  }
                  className="rounded border-[#D97706]"
                />
                Flag this task as blocked
              </label>
              {selectedTask.isBlocked && (
                <input
                  type="text"
                  value={selectedTask.blockerNote || ''}
                  onChange={(e) =>
                    setSelectedTask({ ...selectedTask, blockerNote: e.target.value })
                  }
                  placeholder="Explain the blocker so the Project Manager can resolve it..."
                  className="w-full px-3 py-1.5 text-xs bg-white border border-[#FCD34D] rounded-md"
                />
              )}
            </div>

            {canManage && (
              <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedTask.clientVisible}
                  onChange={(e) =>
                    setSelectedTask({ ...selectedTask, clientVisible: e.target.checked })
                  }
                />
                Include in client-visible progress overview
              </label>
            )}

            <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-3">
              {canManage ? (
                <button
                  type="button"
                  onClick={() => void handleDeleteTask(selectedTask)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#DC2626] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Task
                </button>
              ) : (
                <span className="text-xs text-[#64748B]">
                  Team Member mode: status & blockers editable
                </span>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedTask(null)}
                  className="px-4 py-2 text-xs font-medium text-[#334155] border border-[#E2E8F0] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveTaskModal()}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Task Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateTask}
            className="bg-white border border-[#E2E8F0] rounded-xl max-w-lg w-full p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#0F172A]">Create Kanban Task</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Task Title *</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Build WhatsApp enquiry widget"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Description</label>
              <textarea
                rows={3}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Milestone</label>
                <select
                  value={newMilestoneId}
                  onChange={(e) => setNewMilestoneId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                >
                  <option value="">None</option>
                  {milestones.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Assignee</label>
                <select
                  value={newAssigneeUid}
                  onChange={(e) => setNewAssigneeUid(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                >
                  <option value="">Unassigned</option>
                  {assignableMembers.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Priority</label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                >
                  {TASK_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Due Date</label>
                <input
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">
                Acceptance Criteria (one per line)
              </label>
              <textarea
                rows={2}
                value={newCriteriaText}
                onChange={(e) => setNewCriteriaText(e.target.value)}
                placeholder="Mobile layout verified&#10;Form submissions saved in database"
                className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={newClientVisible}
                onChange={(e) => setNewClientVisible(e.target.checked)}
              />
              Client-visible deliverable task
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[#334155] border border-[#E2E8F0] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
              >
                {saving ? 'Creating...' : 'Create Task'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
