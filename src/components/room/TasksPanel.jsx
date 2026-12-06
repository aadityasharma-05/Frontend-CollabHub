import React, { useMemo, useState } from 'react';
import { Avatar, Button, EmptyState, ErrorNote } from '../ui.jsx';
import { displayName } from '../../lib/format.js';

const PRIORITY = {
  high: { label: 'High', className: 'bg-[#f8dfdb] text-[#8d3b2c]' },
  medium: { label: 'Medium', className: 'bg-[#f6e7c4] text-[#7a5410]' },
  low: { label: 'Low', className: 'bg-[#e6ecf2] text-[#2f4858]' },
};
const STATUS = { todo: 'To do', doing: 'In progress', done: 'Done' };

const isOverdue = (t) => t.dueDate && t.status !== 'done' && new Date(t.dueDate) < new Date(new Date().toDateString());

const TaskRow = ({ task, members, canWrite, onUpdate, onDelete }) => {
  const [open, setOpen] = useState(false);
  const done = task.status === 'done';
  return (
    <li className={`rounded-2xl border bg-white/80 p-3 transition ${done ? 'border-transparent opacity-70' : 'border-[var(--border-soft)]'}`}>
      <div className="flex items-start gap-2.5">
        <button type="button" disabled={!canWrite} aria-label={done ? 'Mark as not done' : 'Mark as done'}
          onClick={() => onUpdate(task, { status: done ? 'todo' : 'done' })}
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition ${done ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[#b9c4bd] hover:border-[var(--accent)]'}`}>
          {done ? <i className="ri-check-line text-xs" /> : null}
        </button>
        <button type="button" onClick={() => setOpen((v) => !v)} className="min-w-0 flex-1 text-left">
          <p className={`text-sm font-medium text-[var(--text-strong)] ${done ? 'line-through' : ''}`}>{task.title}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className={`rounded-full px-2 py-0.5 font-semibold ${PRIORITY[task.priority]?.className}`}>{PRIORITY[task.priority]?.label}</span>
            {task.status === 'doing' ? <span className="rounded-full bg-[#dcefe4] px-2 py-0.5 font-semibold text-[#154837]">In progress</span> : null}
            {task.dueDate ? (
              <span className={`rounded-full px-2 py-0.5 font-semibold ${isOverdue(task) ? 'bg-[#f8dfdb] text-[#8d3b2c]' : 'bg-black/[0.05] text-[var(--text-body)]'}`}>
                <i className="ri-calendar-line" /> {new Date(task.dueDate).toLocaleDateString([], { month: 'short', day: 'numeric' })}
              </span>
            ) : null}
            {task.source === 'ai' ? <span className="text-[var(--accent)]"><i className="ri-sparkling-2-line" /> from AI</span> : null}
          </div>
        </button>
        {task.assignee ? <Avatar user={task.assignee} size={26} /> : (
          <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full border border-dashed border-[#b9c4bd] text-xs text-[var(--text-muted)]" title="Unassigned">
            <i className="ri-user-line" />
          </span>
        )}
      </div>

      {open ? (
        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--border-soft)] pt-3 text-xs">
          <label className="flex flex-col gap-1">
            <span className="text-[var(--text-muted)]">Status</span>
            <select disabled={!canWrite} value={task.status} onChange={(e) => onUpdate(task, { status: e.target.value })} className="rounded-lg border border-[var(--border-soft)] bg-white px-2 py-1.5">
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[var(--text-muted)]">Priority</span>
            <select disabled={!canWrite} value={task.priority} onChange={(e) => onUpdate(task, { priority: e.target.value })} className="rounded-lg border border-[var(--border-soft)] bg-white px-2 py-1.5">
              {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[var(--text-muted)]">Assignee</span>
            <select disabled={!canWrite} value={task.assignee?._id || ''} onChange={(e) => onUpdate(task, { assignee: e.target.value || null })} className="rounded-lg border border-[var(--border-soft)] bg-white px-2 py-1.5">
              <option value="">Unassigned</option>
              {members.filter((m) => m.role !== 'viewer').map((m) => <option key={m._id} value={m._id}>{displayName(m)}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[var(--text-muted)]">Due date</span>
            <input disabled={!canWrite} type="date" value={task.dueDate ? task.dueDate.slice(0, 10) : ''} onChange={(e) => onUpdate(task, { dueDate: e.target.value || null })}
              className="rounded-lg border border-[var(--border-soft)] bg-white px-2 py-1" />
          </label>
          <p className="col-span-2 text-[var(--text-muted)]">Added by {displayName(task.createdBy)}</p>
          {canWrite ? (
            <button type="button" onClick={() => onDelete(task)} className="col-span-2 justify-self-start font-semibold text-[var(--danger-strong)] hover:underline">
              <i className="ri-delete-bin-6-line" /> Delete task
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
};

const TasksPanel = ({ tasks, members, me, permissions, aiEnabled, onCreate, onUpdate, onDelete, onExtract }) => {
  const [title, setTitle] = useState('');
  const [filter, setFilter] = useState('open');
  const [error, setError] = useState('');
  const canWrite = permissions['tasks:write'];

  const counts = useMemo(() => ({
    open: tasks.filter((t) => t.status !== 'done').length,
    mine: tasks.filter((t) => t.assignee?._id === me?._id && t.status !== 'done').length,
    done: tasks.filter((t) => t.status === 'done').length,
  }), [tasks, me]);

  const visible = tasks.filter((t) => (filter === 'open' ? t.status !== 'done' : filter === 'mine' ? t.assignee?._id === me?._id && t.status !== 'done' : filter === 'done' ? t.status === 'done' : true))
    .sort((a, b) => ({ doing: 0, todo: 1, done: 2 }[a.status] - { doing: 0, todo: 1, done: 2 }[b.status])
      || ({ high: 0, medium: 1, low: 2 }[a.priority] - { high: 0, medium: 1, low: 2 }[b.priority]));

  const add = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setError('');
    try {
      await onCreate({ title: title.trim() });
      setTitle('');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="flex h-full flex-col">
      {canWrite ? (
        <form onSubmit={add} className="field-shell flex items-center gap-2 rounded-xl px-3 py-1.5">
          <i className="ri-add-line text-[var(--text-muted)]" />
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Add a task and press Enter" className="w-full bg-transparent py-1 text-sm outline-none" />
        </form>
      ) : null}
      {canWrite && aiEnabled ? (
        <Button variant="soft" className="mt-2 w-full" onClick={onExtract}>
          <i className="ri-sparkling-2-line" /> Find tasks in the chat with AI
        </Button>
      ) : null}
      <div className="mt-2"><ErrorNote>{error}</ErrorNote></div>

      <div className="mt-3 flex gap-1 rounded-xl bg-black/[0.04] p-1 text-xs font-semibold">
        {[['open', `Open ${counts.open}`], ['mine', `Mine ${counts.mine}`], ['done', `Done ${counts.done}`], ['all', 'All']].map(([k, label]) => (
          <button key={k} type="button" onClick={() => setFilter(k)}
            className={`flex-1 rounded-lg px-2 py-1.5 transition ${filter === k ? 'bg-white text-[var(--text-strong)] shadow-sm' : 'text-[var(--text-muted)]'}`}>{label}</button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState icon="ri-checkbox-multiple-line"
          title={filter === 'done' ? 'Nothing finished yet' : filter === 'mine' ? 'Nothing assigned to you' : 'No open tasks'}
          text={canWrite ? 'Add one above, turn a chat message into a task, or let AI find them in the conversation.' : 'Tasks added by members show up here.'} />
      ) : (
        <ul className="mt-3 space-y-2">
          {visible.map((t) => <TaskRow key={t._id} task={t} members={members} canWrite={canWrite} onUpdate={onUpdate} onDelete={onDelete} />)}
        </ul>
      )}
    </div>
  );
};

export default TasksPanel;
