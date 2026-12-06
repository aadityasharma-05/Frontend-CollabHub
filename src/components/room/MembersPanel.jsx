import React, { useState } from 'react';
import { Avatar, Button, RoleBadge } from '../ui.jsx';
import { displayName, timeAgo, ROLE_META } from '../../lib/format.js';

// Which roles the viewer can assign to a member with `targetRole`.
const assignableRoles = (myRole, targetRole) => {
  if (targetRole === 'owner') return [];
  if (myRole === 'owner') return ['admin', 'member', 'viewer'];
  if (myRole === 'admin' && targetRole !== 'admin') return ['member', 'viewer'];
  return [];
};

const MembersPanel = ({ project, me, online, onAdd, onInvite, onChangeRole, onRemove, onLeave, onMention }) => {
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(null);
  const perms = project.permissions;
  const q = filter.trim().toLowerCase();
  const members = project.members.filter((m) => !q || m.email.toLowerCase().includes(q) || (m.name || '').toLowerCase().includes(q));
  const onlineCount = project.members.filter((m) => online.has(m._id)).length;

  const run = async (id, fn) => {
    setBusy(id);
    try { await fn(); } finally { setBusy(null); }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-[var(--text-muted)]">
          <b className="text-[var(--text-strong)]">{project.members.length}</b> people · <span className="text-[#23995b]">{onlineCount} online</span>
        </p>
        {perms['members:manage'] ? (
          <div className="flex gap-1.5">
            <Button variant="soft" className="!px-3 !py-1.5" onClick={onInvite}><i className="ri-link" />Invite link</Button>
            <Button className="!px-3 !py-1.5" onClick={onAdd}><i className="ri-user-add-line" />Add</Button>
          </div>
        ) : null}
      </div>

      {project.members.length > 5 ? (
        <div className="field-shell mt-3 flex items-center gap-2 rounded-xl px-3 py-2">
          <i className="ri-search-line text-[var(--text-muted)]" />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find a member" className="w-full bg-transparent text-sm outline-none" />
        </div>
      ) : null}

      <ul className="mt-3 space-y-1.5">
        {members.map((m) => {
          const isMe = m._id === me?._id;
          const roles = assignableRoles(project.myRole, m.role);
          const canRemove = !isMe && m.role !== 'owner' && perms['members:manage'] && (m.role !== 'admin' || project.myRole === 'owner');
          return (
            <li key={m._id} className="group flex items-center gap-3 rounded-2xl border border-transparent p-2 transition hover:border-[var(--border-soft)] hover:bg-white/80">
              <Avatar user={m} size={38} online={online.has(m._id)} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-semibold text-[var(--text-strong)]">{displayName(m)}{isMe ? ' (you)' : ''}</p>
                </div>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  {m.email}{m.joinedAt ? ` · joined ${timeAgo(m.joinedAt)}` : ''}
                </p>
              </div>
              {roles.length && !isMe ? (
                <select
                  value={m.role}
                  disabled={busy === m._id}
                  aria-label={`Role for ${m.email}`}
                  onChange={(e) => run(m._id, () => onChangeRole(m, e.target.value))}
                  className="rounded-lg border border-[var(--border-soft)] bg-white px-2 py-1 text-xs font-semibold text-[var(--text-strong)] outline-none"
                >
                  {[m.role, ...roles.filter((r) => r !== m.role)].map((r) => <option key={r} value={r}>{ROLE_META[r].label}</option>)}
                </select>
              ) : <RoleBadge role={m.role} small />}
              <div className="flex w-14 justify-end gap-0.5">
                {!isMe && m.role !== 'viewer' && onMention ? (
                  <button type="button" title={`Mention ${displayName(m)}`} onClick={() => onMention(m)} className="hidden h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-black/5 group-hover:flex">
                    <i className="ri-at-line" />
                  </button>
                ) : null}
                {canRemove ? (
                  <button type="button" title="Remove from room" disabled={busy === m._id} onClick={() => run(m._id, () => onRemove(m))}
                    className="hidden h-7 w-7 items-center justify-center rounded-lg text-[var(--danger-strong)] hover:bg-[rgba(248,223,219,0.7)] group-hover:flex">
                    <i className="ri-user-unfollow-line" />
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 rounded-2xl bg-black/[0.03] p-3 text-xs leading-5 text-[var(--text-muted)]">
        <p className="font-semibold text-[var(--text-body)]">Roles</p>
        <p><b>Owner</b> deletes the room or transfers it · <b>Admin</b> manages people, invites and pins · <b>Member</b> chats, uploads and edits tasks · <b>Viewer</b> reads only.</p>
      </div>

      {project.myRole !== 'owner' ? (
        <button type="button" onClick={onLeave} className="mt-3 self-start text-xs font-semibold text-[var(--danger-strong)] hover:underline">
          <i className="ri-logout-box-r-line" /> Leave this room
        </button>
      ) : null}
    </div>
  );
};

export default MembersPanel;
