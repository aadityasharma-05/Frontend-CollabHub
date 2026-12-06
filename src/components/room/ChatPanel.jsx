import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import MessageItem from './MessageItem.jsx';
import { Avatar, Spinner } from '../ui.jsx';
import { dayLabel, displayName } from '../../lib/format.js';

const QUICK_PROMPTS = [
  { label: 'Summarize the discussion', text: '@ai summarize the discussion so far' },
  { label: 'Next steps', text: '@ai list the next steps with owners' },
  { label: 'Key points in our documents', text: '@ai what are the key points in our documents?' },
  { label: 'Draft a status update', text: '@ai draft a short status update for stakeholders' },
];

const TONES = [
  { id: 'clearer', label: 'Make it clearer', icon: 'ri-magic-line' },
  { id: 'shorter', label: 'Make it shorter', icon: 'ri-scissors-cut-line' },
  { id: 'formal', label: 'More professional', icon: 'ri-briefcase-4-line' },
  { id: 'friendly', label: 'More friendly', icon: 'ri-emotion-happy-line' },
  { id: 'fix', label: 'Fix spelling & grammar', icon: 'ri-text-spacing' },
];

const sameGroup = (a, b) => a && b && a.type !== 'system' && b.type !== 'system'
  && a.type === b.type && String(a.sender?._id) === String(b.sender?._id)
  && !b.replyTo && new Date(b.timestamp) - new Date(a.timestamp) < 5 * 60 * 1000;

const ChatPanel = ({
  messages, me, members, permissions, online, hasMore, loadingOlder, onLoadOlder, typingUsers, aiThinking, aiEnabled,
  highlightId, onSend, onTyping, onReact, onEdit, onDelete, onPin, onMakeTask, onRewrite, onJumpTo, composerRef: externalRef,
}) => {
  const listRef = useRef(null);
  const localRef = useRef(null);
  const inputRef = externalRef || localRef;
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [mention, setMention] = useState(null); // { query, start }
  const [mentionIndex, setMentionIndex] = useState(0);
  const [toneMenu, setToneMenu] = useState(false);
  const [rewriting, setRewriting] = useState(false);
  const [undoDraft, setUndoDraft] = useState(null);
  const [rewriteError, setRewriteError] = useState('');
  const stickToBottom = useRef(true);
  const prevHeight = useRef(0);
  const typingTimer = useRef(null);
  const isTyping = useRef(false);

  // Keep the view pinned to the bottom for new messages, and keep position when older ones load.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (prevHeight.current && loadingOlder === false && el.scrollTop < 50 && !stickToBottom.current) {
      el.scrollTop = el.scrollHeight - prevHeight.current;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
    prevHeight.current = el.scrollHeight;
  }, [messages, loadingOlder, aiThinking, typingUsers.length]);

  const onScroll = () => {
    const el = listRef.current;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (el.scrollTop < 40 && hasMore && !loadingOlder) {
      prevHeight.current = el.scrollHeight;
      onLoadOlder();
    }
  };

  useEffect(() => {
    if (highlightId) {
      document.getElementById(`msg-${highlightId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightId]);

  const mentionOptions = useMemo(() => {
    if (!mention) return [];
    const q = mention.query.toLowerCase();
    const people = members
      .filter((m) => m._id !== me?._id)
      .filter((m) => !q || m.email.toLowerCase().includes(q) || (m.name || '').toLowerCase().includes(q))
      .map((m) => ({ key: m._id, handle: m.email.split('@')[0], label: displayName(m), sub: m.email, user: m }));
    const ai = aiEnabled && 'ai'.startsWith(q) ? [{ key: 'ai', handle: 'ai', label: 'AI Assistant', sub: 'Ask the assistant', ai: true }] : [];
    return [...ai, ...people].slice(0, 6);
  }, [mention, members, me, aiEnabled]);

  const setTyping = (value) => {
    if (isTyping.current !== value) {
      isTyping.current = value;
      onTyping(value);
    }
  };

  const handleChange = (e) => {
    const value = e.target.value;
    setDraft(value);
    setUndoDraft(null);
    const caret = e.target.selectionStart;
    const before = value.slice(0, caret);
    const match = before.match(/(?:^|\s)@([\w.+-]*)$/);
    setMention(match ? { query: match[1], start: caret - match[1].length - 1 } : null);
    setMentionIndex(0);

    setTyping(Boolean(value.trim()));
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => setTyping(false), 2500);
  };

  const pickMention = (opt) => {
    const el = inputRef.current;
    const caret = el?.selectionStart ?? draft.length;
    const next = `${draft.slice(0, mention.start)}@${opt.handle} ${draft.slice(caret)}`;
    setDraft(next);
    setMention(null);
    requestAnimationFrame(() => {
      el?.focus();
      const pos = mention.start + opt.handle.length + 2;
      el?.setSelectionRange(pos, pos);
    });
  };

  const send = (text = draft) => {
    const value = text.trim();
    if (!value) return;
    onSend(value, replyTo);
    setDraft('');
    setReplyTo(null);
    setMention(null);
    setUndoDraft(null);
    setTyping(false);
    stickToBottom.current = true;
  };

  const handleKeyDown = (e) => {
    if (mention && mentionOptions.length) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setMentionIndex((i) => (i + 1) % mentionOptions.length); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setMentionIndex((i) => (i - 1 + mentionOptions.length) % mentionOptions.length); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickMention(mentionOptions[mentionIndex]); return; }
      if (e.key === 'Escape') { setMention(null); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
    if (e.key === 'Escape' && replyTo) setReplyTo(null);
  };

  const rewrite = async (tone) => {
    setToneMenu(false);
    setRewriteError('');
    setRewriting(true);
    try {
      const text = await onRewrite(draft, tone);
      setUndoDraft(draft);
      setDraft(text);
      inputRef.current?.focus();
    } catch (err) {
      setRewriteError(err.message);
    } finally {
      setRewriting(false);
    }
  };

  // Exposed to the parent through the composer ref: reply / ask AI from a message.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.startReply = (msg, prefix = '') => {
      setReplyTo(msg);
      if (prefix) setDraft((d) => (d.startsWith(prefix) ? d : `${prefix}${d}`));
      requestAnimationFrame(() => el.focus());
    };
    el.prefill = (text) => {
      setDraft(text);
      requestAnimationFrame(() => el.focus());
    };
  });

  const typingText = typingUsers.length === 0 ? ''
    : typingUsers.length === 1 ? `${displayName(typingUsers[0])} is typing`
      : typingUsers.length === 2 ? `${displayName(typingUsers[0])} and ${displayName(typingUsers[1])} are typing`
        : 'Several people are typing';

  const rows = [];
  messages.forEach((msg, i) => {
    const prev = messages[i - 1];
    if (!prev || new Date(prev.timestamp).toDateString() !== new Date(msg.timestamp).toDateString()) {
      rows.push(
        <div key={`day-${msg._id}`} className="sticky top-0 z-[5] my-3 flex justify-center">
          <span className="rounded-full border border-[var(--border-soft)] bg-[#fffdf8]/95 px-3 py-1 text-xs font-semibold text-[var(--text-muted)] shadow-sm">{dayLabel(msg.timestamp)}</span>
        </div>,
      );
    }
    rows.push(
      <MessageItem
        key={msg._id}
        msg={msg}
        grouped={sameGroup(prev, msg)}
        me={me}
        members={members}
        permissions={permissions}
        highlighted={highlightId === msg._id}
        onReply={(m) => inputRef.current?.startReply(m)}
        onAskAI={(m) => inputRef.current?.startReply(m, '@ai ')}
        onReact={onReact}
        onEdit={onEdit}
        onDelete={onDelete}
        onPin={onPin}
        onMakeTask={onMakeTask}
        onJumpTo={onJumpTo}
      />,
    );
  });

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div ref={listRef} onScroll={onScroll} className="soft-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-4 sm:px-4">
        {hasMore ? (
          <div className="flex justify-center py-3">
            <button type="button" onClick={onLoadOlder} disabled={loadingOlder} className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[var(--text-body)] shadow-sm hover:bg-[#f7f5ef]">
              {loadingOlder ? <Spinner className="h-3 w-3" /> : 'Load older messages'}
            </button>
          </div>
        ) : null}

        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--accent-soft)] text-3xl text-[var(--accent)]">
              <i className="ri-chat-smile-3-line" />
            </div>
            <h3 className="mt-4 text-xl font-bold">Start the conversation</h3>
            <p className="mt-2 max-w-sm text-sm text-[var(--text-muted)]">
              Say hello, share an update, or mention <span className="font-semibold text-[var(--accent)]">@ai</span> to get help from the assistant.
            </p>
          </div>
        ) : rows}

        {aiThinking ? (
          <div className="mt-3 flex items-center gap-3 px-3">
            <Avatar ai size={36} />
            <div className="flex items-center gap-1.5 rounded-2xl bg-[var(--accent-soft)] px-4 py-3">
              <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--accent)] [animation-delay:-0.3s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--accent)] [animation-delay:-0.15s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--accent)]" />
              <span className="ml-2 text-xs font-semibold text-[var(--accent-strong)]">AI is thinking…</span>
            </div>
          </div>
        ) : null}
      </div>

      <div className="border-t border-[var(--border-soft)] bg-[#fffdf8]/80 px-3 pb-3 pt-2 sm:px-4">
        <div className="h-5 px-1 text-xs text-[var(--text-muted)]">
          {typingText ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="flex gap-0.5">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--text-muted)] [animation-delay:-0.3s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--text-muted)] [animation-delay:-0.15s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--text-muted)]" />
              </span>
              {typingText}
            </span>
          ) : null}
        </div>

        {!permissions['chat:send'] ? (
          <div className="flex items-center gap-3 rounded-2xl border border-[var(--border-soft)] bg-[#efe9f5]/60 px-4 py-3 text-sm text-[#5b437f]">
            <i className="ri-eye-line text-lg" />
            You are a viewer in this room. You can read everything, but only members can post. Ask an admin to change your role.
          </div>
        ) : (
          <>
            {draft.trim() === '' && !replyTo && aiEnabled ? (
              <div className="soft-scrollbar mb-2 flex gap-2 overflow-x-auto pb-1">
                {QUICK_PROMPTS.map((p) => (
                  <button key={p.text} type="button" onClick={() => send(p.text)}
                    className="shrink-0 rounded-full border border-[var(--border-soft)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--text-body)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]">
                    <i className="ri-sparkling-2-line mr-1 text-[var(--accent)]" />{p.label}
                  </button>
                ))}
              </div>
            ) : null}

            {replyTo ? (
              <div className="mb-2 flex items-start gap-2 rounded-xl border-l-[3px] border-[var(--accent)] bg-[var(--accent-soft)]/60 px-3 py-2 text-sm">
                <i className="ri-reply-line mt-0.5 text-[var(--accent)]" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[var(--accent-strong)]">
                    Replying to {replyTo.type === 'ai' ? 'AI Assistant' : displayName(replyTo.sender)}
                  </p>
                  <p className="truncate text-xs text-[var(--text-body)]">{replyTo.message}</p>
                </div>
                <button type="button" aria-label="Cancel reply" onClick={() => setReplyTo(null)} className="text-[var(--text-muted)] hover:text-[var(--text-strong)]">
                  <i className="ri-close-line" />
                </button>
              </div>
            ) : null}

            {rewriteError ? <p className="mb-2 text-xs text-[var(--danger-strong)]">{rewriteError}</p> : null}
            {undoDraft !== null ? (
              <p className="mb-2 text-xs text-[var(--accent-strong)]">
                <i className="ri-sparkling-2-line" /> Rewritten by AI.{' '}
                <button type="button" className="font-semibold underline" onClick={() => { setDraft(undoDraft); setUndoDraft(null); }}>Undo</button>
              </p>
            ) : null}

            <div className="relative">
              {mention && mentionOptions.length ? (
                <div className="absolute bottom-full left-0 z-20 mb-2 w-72 overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-white shadow-xl">
                  <p className="px-3 pt-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Mention</p>
                  {mentionOptions.map((opt, i) => (
                    <button key={opt.key} type="button" onMouseDown={(e) => { e.preventDefault(); pickMention(opt); }}
                      className={`flex w-full items-center gap-3 px-3 py-2 text-left ${i === mentionIndex ? 'bg-[var(--accent-soft)]' : 'hover:bg-black/[0.03]'}`}>
                      <Avatar user={opt.user} ai={opt.ai} size={28} online={opt.user && online.has(opt.user._id)} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-[var(--text-strong)]">{opt.label}</span>
                        <span className="block truncate text-xs text-[var(--text-muted)]">{opt.sub}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="field-shell flex items-end gap-2 rounded-2xl px-3 py-2">
                <textarea
                  ref={inputRef}
                  value={draft}
                  onChange={handleChange}
                  onKeyDown={handleKeyDown}
                  onBlur={() => setTimeout(() => setMention(null), 150)}
                  rows={Math.min(6, Math.max(1, draft.split('\n').length))}
                  maxLength={8000}
                  placeholder="Message the room — type @ to mention someone or @ai to ask the assistant"
                  aria-label="Message"
                  className="max-h-40 min-h-[28px] flex-1 resize-none border-none bg-transparent py-1 text-[15px] outline-none"
                />
                {aiEnabled ? (
                  <div className="relative">
                    <button type="button" title="Improve with AI" aria-label="Improve with AI" disabled={!draft.trim() || rewriting}
                      onClick={() => setToneMenu((v) => !v)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-lg text-[var(--accent)] transition hover:bg-[var(--accent-soft)] disabled:opacity-40">
                      {rewriting ? <Spinner className="h-4 w-4" /> : <i className="ri-magic-line" />}
                    </button>
                    {toneMenu ? (
                      <div className="absolute bottom-11 right-0 z-20 w-56 overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-white py-1 shadow-xl">
                        <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Improve my message</p>
                        {TONES.map((t) => (
                          <button key={t.id} type="button" onClick={() => rewrite(t.id)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[var(--accent-soft)]">
                            <i className={`${t.icon} text-[var(--accent)]`} />{t.label}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <button type="button" onClick={() => send()} disabled={!draft.trim()} aria-label="Send message"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-lg text-white transition hover:bg-[var(--accent-strong)] disabled:opacity-40">
                  <i className="ri-send-plane-2-fill" />
                </button>
              </div>
              <p className="mt-1 hidden px-1 text-[11px] text-[var(--text-muted)] sm:block">
                <b>Enter</b> to send · <b>Shift + Enter</b> for a new line · hover a message to reply, react or make it a task
              </p>
            </div>
          </>
        )}
      </div>
    </section>
  );
};

export default ChatPanel;
