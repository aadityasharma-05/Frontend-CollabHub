import React, { useEffect, useRef, useState } from 'react';
import axios from '../../config/axios.js';
import { Avatar, Button, ErrorNote, Modal, RichText, RoleBadge, Spinner } from '../ui.jsx';
import { apiError, displayName, timeAgo, ROLE_HELP, ROLE_META } from '../../lib/format.js';

// ---------------------------------------------------------------- Add people

export const AddMembersModal = ({ project, onClose, onAdded }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState([]);
  const [role, setRole] = useState('member');
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const memberIds = new Set(project.members.map((m) => m._id));
  const roles = project.myRole === 'owner' ? ['member', 'viewer', 'admin'] : ['member', 'viewer'];

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setResults([]); return undefined; }
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await axios.get('/users/search/query', { params: { query: q, limit: 10 } });
        setResults(res.data.users || []);
      } catch (err) {
        setError(apiError(err, 'Search failed'));
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const toggle = (u) => setSelected((prev) => (prev.some((p) => p._id === u._id) ? prev.filter((p) => p._id !== u._id) : [...prev, u]));

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await axios.post(`/projects/${project._id}/members`, { users: selected.map((u) => u._id), role });
      onAdded(res.data.project);
      onClose();
    } catch (err) {
      setError(apiError(err, 'Could not add people'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Add people" subtitle="Search everyone with a CooWork account by name or email" icon="ri-user-add-line" onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={!selected.length || saving}>
            {saving ? <Spinner className="h-4 w-4" /> : <i className="ri-user-add-line" />}
            Add {selected.length || ''} as {ROLE_META[role].label.toLowerCase()}{selected.length > 1 ? 's' : ''}
          </Button>
        </>
      )}>
      <div className="field-shell flex items-center gap-2 rounded-xl px-3 py-2.5">
        <i className="ri-search-line text-[var(--text-muted)]" />
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type a name or email" className="w-full bg-transparent outline-none" />
        {searching ? <Spinner className="h-4 w-4" /> : null}
      </div>

      {selected.length ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {selected.map((u) => (
            <button key={u._id} type="button" onClick={() => toggle(u)} className="flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] py-1 pl-1 pr-2.5 text-xs font-semibold text-[var(--accent-strong)]">
              <Avatar user={u} size={20} />{displayName(u)}<i className="ri-close-line" />
            </button>
          ))}
        </div>
      ) : null}

      <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto">
        {query.trim().length < 2 ? (
          <li className="py-6 text-center text-sm text-[var(--text-muted)]">Type at least 2 characters. People need an account first; for anyone else, share an invite link.</li>
        ) : results.length === 0 && !searching ? (
          <li className="py-6 text-center text-sm text-[var(--text-muted)]">No one found. Share an invite link instead.</li>
        ) : results.map((u) => {
          const already = memberIds.has(u._id);
          const checked = selected.some((s) => s._id === u._id);
          return (
            <li key={u._id}>
              <button type="button" disabled={already} onClick={() => toggle(u)}
                className={`flex w-full items-center gap-3 rounded-xl p-2 text-left transition ${checked ? 'bg-[var(--accent-soft)]' : 'hover:bg-black/[0.03]'} disabled:opacity-60`}>
                <Avatar user={u} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-[var(--text-strong)]">{displayName(u)}</span>
                  <span className="block truncate text-xs text-[var(--text-muted)]">{u.email}</span>
                </span>
                {already ? <span className="text-xs text-[var(--text-muted)]">Already here</span> : (
                  <span className={`flex h-5 w-5 items-center justify-center rounded-md border-2 ${checked ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[#b9c4bd]'}`}>
                    {checked ? <i className="ri-check-line text-xs" /> : null}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-4">
        <p className="text-sm font-semibold text-[var(--text-strong)]">Role</p>
        <div className="mt-2 grid gap-2">
          {roles.map((r) => (
            <label key={r} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${role === r ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50' : 'border-[var(--border-soft)]'}`}>
              <input type="radio" name="role" checked={role === r} onChange={() => setRole(r)} className="mt-1 accent-[var(--accent)]" />
              <span><RoleBadge role={r} small /><span className="mt-1 block text-xs text-[var(--text-muted)]">{ROLE_HELP[r]}</span></span>
            </label>
          ))}
        </div>
      </div>
      <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>
    </Modal>
  );
};

// ---------------------------------------------------------------- Invite link

export const InviteModal = ({ project, onClose, onUpdated }) => {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const invite = project.invite || { enabled: false, role: 'member' };
  const link = invite.enabled && invite.code ? `${window.location.origin}/join/${invite.code}` : '';

  const update = async (body) => {
    setBusy(true);
    setError('');
    try {
      const res = await axios.put(`/projects/${project._id}/invite`, body);
      onUpdated(res.data.project);
    } catch (err) {
      setError(apiError(err, 'Could not update the invite link'));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Copy failed. Select the link and copy it manually.');
    }
  };

  return (
    <Modal title="Invite with a link" subtitle="Anyone with the link can join after signing in" icon="ri-link" onClose={onClose}
      footer={<Button variant="secondary" onClick={onClose}>Done</Button>}>
      <label className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--border-soft)] p-4">
        <span>
          <span className="block font-semibold text-[var(--text-strong)]">Invite link</span>
          <span className="text-sm text-[var(--text-muted)]">{invite.enabled ? 'On: people can join with the link' : 'Off: nobody can join with a link'}</span>
        </span>
        <button type="button" role="switch" aria-checked={invite.enabled} disabled={busy} onClick={() => update({ enabled: !invite.enabled })}
          className={`relative h-7 w-12 rounded-full transition ${invite.enabled ? 'bg-[var(--accent)]' : 'bg-[#cfd6d1]'}`}>
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${invite.enabled ? 'left-6' : 'left-1'}`} />
        </button>
      </label>

      {invite.enabled ? (
        <>
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[var(--border-soft)] bg-white p-1.5 pl-3">
            <input readOnly value={link} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-body)] outline-none" />
            <Button onClick={copy} className="!py-1.5">{copied ? <><i className="ri-check-line" />Copied</> : <><i className="ri-file-copy-line" />Copy</>}</Button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            {['member', 'viewer'].map((r) => (
              <button key={r} type="button" disabled={busy} onClick={() => update({ role: r })}
                className={`rounded-xl border p-3 text-left ${invite.role === r ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50' : 'border-[var(--border-soft)]'}`}>
                <RoleBadge role={r} small />
                <span className="mt-1 block text-xs text-[var(--text-muted)]">Join as {r}: {ROLE_HELP[r].toLowerCase()}</span>
              </button>
            ))}
          </div>

          <button type="button" disabled={busy} onClick={() => update({ regenerate: true, enabled: true })} className="mt-4 text-sm font-semibold text-[var(--danger-strong)] hover:underline">
            <i className="ri-refresh-line" /> Reset link (the old link stops working)
          </button>
        </>
      ) : null}
      <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>
    </Modal>
  );
};

// ---------------------------------------------------------------- Room settings

export const SettingsModal = ({ project, me, onClose, onUpdated, onDeleted, onLeft, onCleared }) => {
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description || '');
  const [newOwner, setNewOwner] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const perms = project.permissions;

  const run = async (key, fn) => {
    setBusy(key);
    setError('');
    try { await fn(); } catch (err) { setError(apiError(err)); } finally { setBusy(''); }
  };

  const save = () => run('save', async () => {
    const res = await axios.patch(`/projects/${project._id}`, { name: name.trim(), description: description.trim() });
    onUpdated(res.data.project);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  });

  return (
    <Modal title="Room settings" subtitle={`You are ${ROLE_META[project.myRole].label.toLowerCase()} of this room`} icon="ri-settings-4-line" onClose={onClose} width="max-w-xl">
      <section>
        <h4 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">Details</h4>
        <label className="mt-3 block">
          <span className="mb-1 block text-sm font-medium text-[var(--text-strong)]">Room name</span>
          <input disabled={!perms['room:edit']} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className="field-shell w-full rounded-xl px-3 py-2.5 outline-none" />
        </label>
        <label className="mt-3 block">
          <span className="mb-1 block text-sm font-medium text-[var(--text-strong)]">Description</span>
          <textarea disabled={!perms['room:edit']} value={description} maxLength={500} rows={3} onChange={(e) => setDescription(e.target.value)} className="field-shell w-full resize-none rounded-xl px-3 py-2.5 outline-none" />
        </label>
        {perms['room:edit'] ? (
          <Button className="mt-3" onClick={save} disabled={busy === 'save' || !name.trim() || (name === project.name && description === (project.description || ''))}>
            {busy === 'save' ? <Spinner className="h-4 w-4" /> : saved ? <i className="ri-check-line" /> : null}{saved ? 'Saved' : 'Save changes'}
          </Button>
        ) : <p className="mt-2 text-xs text-[var(--text-muted)]">Only admins can change room details.</p>}
      </section>

      {perms['room:transfer'] ? (
        <section className="mt-6 border-t border-[var(--border-soft)] pt-5">
          <h4 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">Transfer ownership</h4>
          <p className="mt-1 text-sm text-[var(--text-muted)]">The new owner gets full control. You stay in the room as an admin.</p>
          <div className="mt-3 flex gap-2">
            <select value={newOwner} onChange={(e) => setNewOwner(e.target.value)} className="field-shell min-w-0 flex-1 rounded-xl px-3 py-2 text-sm outline-none">
              <option value="">Choose a member</option>
              {project.members.filter((m) => m._id !== me._id).map((m) => <option key={m._id} value={m._id}>{displayName(m)} ({m.email})</option>)}
            </select>
            <Button variant="secondary" disabled={!newOwner || busy === 'transfer'} onClick={() => run('transfer', async () => {
              const res = await axios.post(`/projects/${project._id}/transfer`, { memberId: newOwner });
              onUpdated(res.data.project);
              setNewOwner('');
            })}>Transfer</Button>
          </div>
        </section>
      ) : null}

      <section className="mt-6 rounded-2xl border border-[rgba(141,59,44,0.25)] p-4">
        <h4 className="text-sm font-bold uppercase tracking-wider text-[var(--danger-strong)]">Danger zone</h4>
        {perms['chat:clear'] ? (
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-sm text-[var(--text-body)]">Clear the chat history for everyone. Tasks and documents stay.</p>
            <Button variant="secondary" disabled={busy === 'clear'} onClick={() => {
              if (window.confirm('Clear all messages in this room for everyone? This cannot be undone.')) {
                run('clear', async () => { await axios.delete(`/chat/${project._id}`); onCleared(); });
              }
            }}>Clear chat</Button>
          </div>
        ) : null}
        {project.myRole !== 'owner' ? (
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-sm text-[var(--text-body)]">Leave this room. You will need a new invite to come back.</p>
            <Button variant="secondary" disabled={busy === 'leave'} onClick={() => run('leave', async () => {
              await axios.delete(`/projects/${project._id}/members/${me._id}`);
              onLeft();
            })}>Leave room</Button>
          </div>
        ) : null}
        {perms['room:delete'] ? (
          <div className="mt-4">
            <p className="text-sm text-[var(--text-body)]">Delete the room with all messages, tasks and documents. Type <b>{project.name}</b> to confirm.</p>
            <div className="mt-2 flex gap-2">
              <input value={confirmName} onChange={(e) => setConfirmName(e.target.value)} placeholder={project.name} className="field-shell min-w-0 flex-1 rounded-xl px-3 py-2 text-sm outline-none" />
              <Button variant="danger" disabled={confirmName !== project.name || busy === 'delete'} onClick={() => run('delete', async () => {
                await axios.delete(`/projects/${project._id}`);
                onDeleted();
              })}>Delete room</Button>
            </div>
          </div>
        ) : null}
      </section>
      <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>
    </Modal>
  );
};

// ---------------------------------------------------------------- Catch me up

export const CatchUpModal = ({ projectId, onClose }) => {
  const [state, setState] = useState({ loading: true });
  const [round, setRound] = useState(0);
  useEffect(() => {
    let cancelled = false;
    axios.post(`/ai/${projectId}/summary`)
      .then((res) => !cancelled && setState({ loading: false, ...res.data }))
      .catch((err) => !cancelled && setState({ loading: false, error: apiError(err, 'Could not summarize the room') }));
    return () => { cancelled = true; };
  }, [projectId, round]);
  const load = () => { setState({ loading: true }); setRound((r) => r + 1); };

  return (
    <Modal title="Catch me up" subtitle="A private AI summary of the recent discussion. Only you see this." icon="ri-sparkling-2-line" onClose={onClose}
      footer={<><Button variant="secondary" onClick={load} disabled={state.loading}><i className="ri-refresh-line" />Refresh</Button><Button onClick={onClose}>Got it</Button></>}>
      {state.loading ? (
        <div className="flex items-center gap-3 py-8 text-sm text-[var(--text-muted)]"><Spinner />Reading the conversation…</div>
      ) : state.error ? <ErrorNote>{state.error}</ErrorNote> : (
        <>
          <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-[var(--text-body)]"><RichText text={state.summary} /></div>
          <p className="mt-4 text-xs text-[var(--text-muted)]">Based on the last {state.messageCount} messages.</p>
        </>
      )}
    </Modal>
  );
};

// ---------------------------------------------------------------- AI task suggestions

export const ExtractTasksModal = ({ project, onClose, onCreated }) => {
  const [state, setState] = useState({ loading: true, suggestions: [] });
  const [picked, setPicked] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const members = project.members.filter((m) => m.role !== 'viewer');

  useEffect(() => {
    (async () => {
      try {
        const res = await axios.post(`/ai/${project._id}/extract-tasks`);
        const suggestions = res.data.suggestions || [];
        setState({ loading: false, suggestions });
        setPicked(suggestions.map((s, i) => ({ ...s, key: i, keep: true })));
      } catch (err) {
        setState({ loading: false, suggestions: [] });
        setError(apiError(err, 'Could not read tasks from the chat'));
      }
    })();
  }, [project._id]);

  const edit = (key, patch) => setPicked((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  const chosen = picked.filter((p) => p.keep && p.title.trim());

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await axios.post(`/tasks/${project._id}`, {
        source: 'ai',
        tasks: chosen.map(({ title, assignee, priority }) => ({ title: title.trim(), assignee: assignee || null, priority })),
      });
      onCreated(res.data.tasks);
      onClose();
    } catch (err) {
      setError(apiError(err, 'Could not add the tasks'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Tasks found in the chat" subtitle="Review what the AI found, edit it, and keep what is useful" icon="ri-sparkling-2-line" onClose={onClose} width="max-w-xl"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!chosen.length || saving} onClick={save}>{saving ? <Spinner className="h-4 w-4" /> : null}Add {chosen.length} task{chosen.length === 1 ? '' : 's'}</Button></>}>
      {state.loading ? (
        <div className="flex items-center gap-3 py-8 text-sm text-[var(--text-muted)]"><Spinner />Reading the conversation…</div>
      ) : picked.length === 0 && !error ? (
        <p className="py-6 text-center text-sm text-[var(--text-muted)]">No clear action items in the recent conversation.</p>
      ) : (
        <ul className="space-y-2">
          {picked.map((p) => (
            <li key={p.key} className={`rounded-2xl border p-3 ${p.keep ? 'border-[var(--accent)] bg-[var(--accent-soft)]/30' : 'border-[var(--border-soft)] opacity-60'}`}>
              <div className="flex items-start gap-2">
                <input type="checkbox" checked={p.keep} onChange={(e) => edit(p.key, { keep: e.target.checked })} className="mt-2 accent-[var(--accent)]" aria-label="Keep task" />
                <input value={p.title} onChange={(e) => edit(p.key, { title: e.target.value })} maxLength={200} className="min-w-0 flex-1 rounded-lg bg-white px-2 py-1.5 text-sm outline-none" />
              </div>
              <div className="ml-6 mt-2 flex gap-2 text-xs">
                <select value={p.assignee || ''} onChange={(e) => edit(p.key, { assignee: e.target.value || null })} className="rounded-lg border border-[var(--border-soft)] bg-white px-2 py-1">
                  <option value="">Unassigned</option>
                  {members.map((m) => <option key={m._id} value={m._id}>{displayName(m)}</option>)}
                </select>
                <select value={p.priority} onChange={(e) => edit(p.key, { priority: e.target.value })} className="rounded-lg border border-[var(--border-soft)] bg-white px-2 py-1">
                  <option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
                </select>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>
    </Modal>
  );
};

// ---------------------------------------------------------------- Message → task

export const MessageTaskModal = ({ project, message, onClose, onCreated }) => {
  const [title, setTitle] = useState(message.message.split('\n')[0].slice(0, 200));
  const [assignee, setAssignee] = useState('');
  const [priority, setPriority] = useState('medium');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await axios.post(`/tasks/${project._id}`, {
        title: title.trim(), assignee: assignee || null, priority, dueDate: dueDate || null, source: 'message', messageId: message._id,
      });
      onCreated(res.data.tasks);
      onClose();
    } catch (err) {
      setError(apiError(err, 'Could not create the task'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Turn into a task" icon="ri-checkbox-circle-line" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!title.trim() || saving} onClick={save}>{saving ? <Spinner className="h-4 w-4" /> : null}Create task</Button></>}>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-[var(--text-strong)]">Task</span>
        <textarea autoFocus value={title} maxLength={200} rows={2} onChange={(e) => setTitle(e.target.value)} className="field-shell w-full resize-none rounded-xl px-3 py-2.5 outline-none" />
      </label>
      <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <label className="flex flex-col gap-1"><span className="text-xs text-[var(--text-muted)]">Assignee</span>
          <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className="field-shell rounded-xl px-2 py-2 outline-none">
            <option value="">Unassigned</option>
            {project.members.filter((m) => m.role !== 'viewer').map((m) => <option key={m._id} value={m._id}>{displayName(m)}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1"><span className="text-xs text-[var(--text-muted)]">Priority</span>
          <select value={priority} onChange={(e) => setPriority(e.target.value)} className="field-shell rounded-xl px-2 py-2 outline-none">
            <option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
          </select>
        </label>
        <label className="flex flex-col gap-1"><span className="text-xs text-[var(--text-muted)]">Due</span>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="field-shell rounded-xl px-2 py-1.5 outline-none" />
        </label>
      </div>
      <p className="mt-3 rounded-xl bg-black/[0.03] px-3 py-2 text-xs text-[var(--text-muted)]">From {message.type === 'ai' ? 'AI Assistant' : displayName(message.sender)}: “{message.message.slice(0, 160)}”</p>
      <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>
    </Modal>
  );
};

// ---------------------------------------------------------------- Search

export const SearchModal = ({ project, me, onClose, onJump }) => {
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (q.trim().length < 2) { setResults(null); return undefined; }
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await axios.get(`/chat/${project._id}/search`, { params: { q: q.trim() } });
        setResults(res.data.results || []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q, project._id]);

  const highlight = (text) => {
    const i = text.toLowerCase().indexOf(q.trim().toLowerCase());
    if (i < 0) return text.slice(0, 180);
    const start = Math.max(0, i - 60);
    return (
      <>
        {start > 0 ? '…' : ''}{text.slice(start, i)}
        <mark className="rounded bg-[#f6e7c4] px-0.5">{text.slice(i, i + q.trim().length)}</mark>
        {text.slice(i + q.trim().length, i + 120)}
      </>
    );
  };

  return (
    <Modal title="Search messages" icon="ri-search-line" onClose={onClose} width="max-w-xl">
      <div className="field-shell flex items-center gap-2 rounded-xl px-3 py-2.5">
        <i className="ri-search-line text-[var(--text-muted)]" />
        <input ref={inputRef} autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search words or a person's email" className="w-full bg-transparent outline-none" />
        {loading ? <Spinner className="h-4 w-4" /> : null}
      </div>
      <ul className="mt-3 space-y-1.5">
        {results === null ? (
          <li className="py-6 text-center text-sm text-[var(--text-muted)]">Type at least 2 characters.</li>
        ) : results.length === 0 ? (
          <li className="py-6 text-center text-sm text-[var(--text-muted)]">No messages match “{q}”.</li>
        ) : results.map((m) => (
          <li key={m._id}>
            <button type="button" onClick={() => onJump(m)} className="flex w-full gap-3 rounded-xl p-2.5 text-left hover:bg-black/[0.03]">
              <Avatar user={m.sender} ai={m.type === 'ai'} size={30} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2 text-xs">
                  <b className="text-[var(--text-strong)]">{m.type === 'ai' ? 'AI Assistant' : displayName(m.sender)}{String(m.sender?._id) === String(me?._id) ? ' (you)' : ''}</b>
                  <span className="text-[var(--text-muted)]">{timeAgo(m.timestamp)}</span>
                </span>
                <span className="mt-0.5 block text-sm text-[var(--text-body)]">{highlight(m.message)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
};
