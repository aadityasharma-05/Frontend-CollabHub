import React from 'react';
import { Avatar, EmptyState, RichText } from '../ui.jsx';
import { displayName, timeAgo } from '../../lib/format.js';

const PinnedPanel = ({ pinned, members, me, permissions, onJump, onUnpin }) => (
  pinned.length === 0 ? (
    <EmptyState icon="ri-pushpin-2-line" title="No pinned messages"
      text={permissions['chat:pin'] ? 'Hover a message and click the pin to keep decisions and links here.' : 'Admins can pin important messages, like decisions and links.'} />
  ) : (
    <ul className="space-y-2">
      {pinned.map((m) => (
        <li key={m._id} className="rounded-2xl border border-[var(--border-soft)] bg-white/80 p-3">
          <div className="flex items-center gap-2">
            <Avatar user={m.sender} ai={m.type === 'ai'} size={24} />
            <span className="text-xs font-semibold text-[var(--text-strong)]">{m.type === 'ai' ? 'AI Assistant' : displayName(m.sender)}</span>
            <span className="text-xs text-[var(--text-muted)]">{timeAgo(m.timestamp)}</span>
          </div>
          <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm text-[var(--text-body)]">
            <RichText text={m.message} members={members} meId={me?._id} />
          </p>
          <div className="mt-2 flex gap-3 text-xs font-semibold">
            <button type="button" onClick={() => onJump(m)} className="text-[var(--accent)] hover:underline">Jump to message</button>
            {permissions['chat:pin'] ? <button type="button" onClick={() => onUnpin(m)} className="text-[var(--text-muted)] hover:underline">Unpin</button> : null}
          </div>
        </li>
      ))}
    </ul>
  )
);

export default PinnedPanel;
