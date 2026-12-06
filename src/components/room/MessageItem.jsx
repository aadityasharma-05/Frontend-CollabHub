import React, { useState } from 'react';
import { Avatar, RichText } from '../ui.jsx';
import { displayName, mentionsUser, timeOf } from '../../lib/format.js';

const REACTIONS = ['👍', '❤️', '😂', '🎉', '👀', '✅'];

const ROUTE_LABEL = {
  documents: { text: 'Answered from room documents', icon: 'ri-book-open-line' },
  conversation: { text: 'Answered from the conversation', icon: 'ri-chat-history-line' },
  general: { text: 'General knowledge', icon: 'ri-lightbulb-line' },
};

const ActionButton = ({ icon, label, onClick, danger }) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    onClick={onClick}
    className={`flex h-8 w-8 items-center justify-center rounded-lg text-base transition ${danger ? 'text-[var(--danger-strong)] hover:bg-[rgba(248,223,219,0.7)]' : 'text-[var(--text-body)] hover:bg-black/5'}`}
  >
    <i className={icon} />
  </button>
);

const MessageItem = ({
  msg, grouped, me, members, permissions, highlighted, onReply, onAskAI, onReact, onEdit, onDelete, onPin, onMakeTask, onJumpTo,
}) => {
  const [showReactions, setShowReactions] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(msg.message);

  if (msg.type === 'system') {
    return (
      <div className="my-3 flex justify-center" id={`msg-${msg._id}`}>
        <span className="rounded-full bg-black/[0.04] px-3 py-1 text-xs text-[var(--text-muted)]">
          <i className="ri-information-line mr-1" />
          {msg.message} · {timeOf(msg.timestamp)}
        </span>
      </div>
    );
  }

  const isAi = msg.type === 'ai' || msg.isAI;
  const isMine = !isAi && String(msg.sender?._id) === String(me?._id);
  const mentionsMe = !isMine && !isAi && mentionsUser(msg.message, me);
  const canAct = !msg.deleted && !msg.pending && !msg.ephemeral && !msg.failed;
  const canDelete = canAct && ((isMine && permissions['chat:send']) || permissions['chat:moderate']);
  const route = isAi && msg.route ? ROUTE_LABEL[msg.route] : null;

  const saveEdit = () => {
    const text = draft.trim();
    if (text && text !== msg.message) onEdit(msg, text);
    setEditing(false);
  };

  return (
    <div
      id={`msg-${msg._id}`}
      className={`group relative flex gap-3 rounded-2xl px-3 transition ${grouped ? 'py-0.5' : 'mt-3 pt-2 pb-0.5'}
        ${highlighted ? 'bg-[#fff4d6] ring-2 ring-[#f0d48a]' : mentionsMe ? 'bg-[#fff8e8]' : 'hover:bg-black/[0.025]'}`}
    >
      <div className="w-9 shrink-0">
        {!grouped ? <Avatar user={msg.sender} ai={isAi} size={36} /> : (
          <span className="invisible block pt-1 text-right text-[10px] text-[var(--text-muted)] group-hover:visible">{timeOf(msg.timestamp)}</span>
        )}
      </div>

      <div className="min-w-0 flex-1">
        {!grouped ? (
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className={`text-sm font-semibold ${isAi ? 'text-[var(--accent)]' : 'text-[var(--text-strong)]'}`}>
              {isAi ? 'AI Assistant' : displayName(msg.sender)}
              {isMine ? <span className="ml-1 font-normal text-[var(--text-muted)]">(you)</span> : null}
            </span>
            <span className="text-xs text-[var(--text-muted)]">{timeOf(msg.timestamp)}</span>
            {msg.pinned ? <span className="text-xs font-semibold text-[#9a6b12]"><i className="ri-pushpin-2-fill" /> Pinned</span> : null}
          </div>
        ) : null}

        {msg.replyTo ? (
          <button
            type="button"
            onClick={() => onJumpTo(msg.replyTo.messageId)}
            className="mt-1 flex max-w-full items-start gap-2 rounded-lg border-l-[3px] border-[var(--accent)] bg-black/[0.035] px-2.5 py-1.5 text-left text-xs text-[var(--text-body)] hover:bg-black/[0.06]"
          >
            <i className="ri-reply-line mt-0.5 text-[var(--accent)]" />
            <span className="min-w-0">
              <span className="font-semibold">{msg.replyTo.senderLabel}</span>
              <span className="line-clamp-2 text-[var(--text-muted)]">{msg.replyTo.snippet}</span>
            </span>
          </button>
        ) : null}

        {editing ? (
          <div className="mt-1">
            <textarea
              value={draft}
              autoFocus
              rows={Math.min(6, Math.max(2, draft.split('\n').length))}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveEdit(); }
                if (e.key === 'Escape') setEditing(false);
              }}
              className="w-full resize-none rounded-xl border border-[var(--accent)] bg-white px-3 py-2 text-sm outline-none"
            />
            <p className="mt-1 text-xs text-[var(--text-muted)]">Enter to save · Esc to cancel</p>
          </div>
        ) : msg.deleted ? (
          <p className="mt-0.5 text-sm italic text-[var(--text-muted)]"><i className="ri-delete-bin-line mr-1" />This message was deleted</p>
        ) : (
          <div className={`mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed ${msg.pending ? 'text-[var(--text-muted)]' : 'text-[var(--text-body)]'}`}>
            <RichText text={msg.message} members={members} meId={me?._id} />
            {msg.editedAt ? <span className="ml-1 text-xs text-[var(--text-muted)]">(edited)</span> : null}
          </div>
        )}

        {msg.failed ? (
          <p className="mt-1 text-xs text-[var(--danger-strong)]"><i className="ri-error-warning-line" /> {msg.error || 'Not sent'}</p>
        ) : msg.pending ? (
          <p className="mt-1 text-xs text-[var(--text-muted)]">Sending…</p>
        ) : null}

        {route || msg.sources?.length ? (
          <div className="mt-2 rounded-xl border border-[var(--border-soft)] bg-white/70 p-2.5">
            {route ? (
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                <i className={`${route.icon} mr-1`} />{route.text}
              </p>
            ) : null}
            {msg.sources?.length ? (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {msg.sources.map((s) => (
                  <span key={`${s.ref}-${s.documentId}-${s.chunkIndex}`} title={s.snippet}
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--border-soft)] bg-white px-2.5 py-0.5 text-xs">
                    <span className="font-semibold text-[var(--accent)]">[{s.ref}]</span>
                    <span className="truncate">{s.filename}</span>
                    {s.page ? <span className="text-[var(--text-muted)]">p.{s.page}</span> : null}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {msg.reactions?.length ? (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {msg.reactions.map((r) => {
              const mine = r.users.includes(String(me?._id));
              const who = r.users.map((id) => displayName(members.find((m) => m._id === id))).join(', ');
              return (
                <button key={r.emoji} type="button" title={who} disabled={!permissions['chat:react']}
                  onClick={() => onReact(msg, r.emoji)}
                  className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition ${mine ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)]' : 'border-[var(--border-soft)] bg-white hover:bg-[#f7f5ef]'}`}>
                  <span>{r.emoji}</span><span className="font-semibold">{r.users.length}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {canAct && !editing ? (
        <div className="absolute -top-3 right-2 z-10 hidden items-center rounded-xl border border-[var(--border-soft)] bg-white p-0.5 shadow-md group-hover:flex group-focus-within:flex">
          {permissions['chat:react'] ? (
            <div className="relative">
              <ActionButton icon="ri-emotion-line" label="Add reaction" onClick={() => setShowReactions((v) => !v)} />
              {showReactions ? (
                <div className="absolute right-0 top-9 flex gap-0.5 rounded-xl border border-[var(--border-soft)] bg-white p-1 shadow-lg" onMouseLeave={() => setShowReactions(false)}>
                  {REACTIONS.map((e) => (
                    <button key={e} type="button" className="h-8 w-8 rounded-lg text-lg hover:bg-black/5" onClick={() => { onReact(msg, e); setShowReactions(false); }}>{e}</button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          {permissions['chat:send'] ? <ActionButton icon="ri-reply-line" label="Reply" onClick={() => onReply(msg)} /> : null}
          {permissions['chat:send'] && !isAi ? <ActionButton icon="ri-sparkling-2-line" label="Ask AI about this" onClick={() => onAskAI(msg)} /> : null}
          {permissions['tasks:write'] ? <ActionButton icon="ri-checkbox-circle-line" label="Turn into a task" onClick={() => onMakeTask(msg)} /> : null}
          <ActionButton icon="ri-file-copy-line" label="Copy text" onClick={() => navigator.clipboard?.writeText(msg.message)} />
          {permissions['chat:pin'] ? (
            <ActionButton icon={msg.pinned ? 'ri-unpin-line' : 'ri-pushpin-2-line'} label={msg.pinned ? 'Unpin' : 'Pin message'} onClick={() => onPin(msg, !msg.pinned)} />
          ) : null}
          {isMine && permissions['chat:send'] ? <ActionButton icon="ri-edit-line" label="Edit" onClick={() => { setDraft(msg.message); setEditing(true); }} /> : null}
          {canDelete ? <ActionButton icon="ri-delete-bin-6-line" label="Delete" danger onClick={() => onDelete(msg)} /> : null}
        </div>
      ) : null}
    </div>
  );
};

export default React.memo(MessageItem);
