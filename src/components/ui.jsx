import React, { useEffect } from 'react';
import { displayName, initials, colorFor, ROLE_META } from '../lib/format.js';

// ---------------------------------------------------------------- components

export const Avatar = ({ user, size = 36, online = false, ai = false }) => (
  <div className="relative shrink-0" style={{ width: size, height: size }}>
    <div
      className="flex h-full w-full items-center justify-center rounded-full font-semibold text-white"
      style={{ background: ai ? 'linear-gradient(135deg,#1f6b52,#2e9c7a)' : colorFor(user?._id || user?.email), fontSize: size * 0.38 }}
      title={ai ? 'AI Assistant' : user?.email}
    >
      {ai ? <i className="ri-sparkling-2-fill" /> : initials(user)}
    </div>
    {online ? <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#2fb36d]" /> : null}
  </div>
);

export const RoleBadge = ({ role, small = false }) => {
  const meta = ROLE_META[role] || ROLE_META.member;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-semibold ${meta.className} ${small ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'}`}>
      <i className={meta.icon} />
      {meta.label}
    </span>
  );
};

export const Spinner = ({ className = 'h-5 w-5' }) => (
  <span className={`inline-block animate-spin rounded-full border-2 border-[var(--border-soft)] border-t-[var(--accent)] ${className}`} />
);

export const Button = ({ variant = 'primary', className = '', children, ...props }) => {
  const styles = {
    primary: 'bg-[var(--accent)] text-white hover:bg-[var(--accent-strong)]',
    secondary: 'border border-[var(--border-soft)] bg-white text-[var(--text-strong)] hover:bg-[#f7f5ef]',
    ghost: 'text-[var(--text-body)] hover:bg-black/5',
    danger: 'bg-[var(--danger-strong)] text-white hover:bg-[#702c20]',
    soft: 'bg-[var(--accent-soft)] text-[var(--accent-strong)] hover:bg-[#cfe7d9]',
  };
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${styles[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};

export const Modal = ({ title, subtitle, icon, onClose, children, footer, width = 'max-w-lg' }) => {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(30,43,35,0.35)] p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[92dvh] w-full ${width} flex-col overflow-hidden rounded-t-[28px] bg-[#fffdf8] shadow-2xl sm:rounded-[28px]`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-soft)] px-6 py-5">
          <div className="flex items-start gap-3">
            {icon ? (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-lg text-[var(--accent)]">
                <i className={icon} />
              </div>
            ) : null}
            <div>
              <h3 className="text-xl font-bold">{title}</h3>
              {subtitle ? <p className="mt-0.5 text-sm text-[var(--text-muted)]">{subtitle}</p> : null}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-black/5">
            <i className="ri-close-line text-xl" />
          </button>
        </div>
        <div className="soft-scrollbar flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border-soft)] px-6 py-4">{footer}</div> : null}
      </div>
    </div>
  );
};

export const ErrorNote = ({ children }) => (children ? (
  <p className="rounded-xl bg-[rgba(248,223,219,0.6)] px-3 py-2 text-sm text-[var(--danger-strong)]">
    <i className="ri-error-warning-line mr-1" />
    {children}
  </p>
) : null);

export const EmptyState = ({ icon, title, text, action }) => (
  <div className="flex flex-col items-center px-4 py-8 text-center">
    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-2xl text-[var(--accent)]">
      <i className={icon} />
    </div>
    <p className="mt-3 font-semibold text-[var(--text-strong)]">{title}</p>
    {text ? <p className="mt-1 max-w-xs text-sm text-[var(--text-muted)]">{text}</p> : null}
    {action ? <div className="mt-4">{action}</div> : null}
  </div>
);

// Light formatting for chat text: **bold**, `code`, links, @mentions and line breaks.
export const RichText = ({ text, members = [], meId }) => {
  if (!text) return null;
  const names = new Map();
  members.forEach((m) => {
    names.set(m.email.toLowerCase(), m);
    if (m.name) names.set(m.name.toLowerCase().replace(/\s+/g, ''), m);
    names.set(m.email.split('@')[0].toLowerCase(), m);
  });
  const TOKEN = /(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s]+|@[\w.+-]+(?:@[\w.-]+\.\w+)?)/g;
  return text.split(TOKEN).map((part, i) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={i} className="rounded bg-black/[0.06] px-1.5 py-0.5 font-mono text-[0.85em]">{part.slice(1, -1)}</code>;
    }
    if (/^https?:\/\//.test(part)) {
      return <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="underline decoration-1 underline-offset-2">{part}</a>;
    }
    if (part.startsWith('@')) {
      const key = part.slice(1).toLowerCase();
      if (key === 'ai') {
        return <span key={i} className="rounded-md bg-[var(--accent-soft)] px-1 font-semibold text-[var(--accent)]">@ai</span>;
      }
      const m = names.get(key);
      if (m) {
        const isMe = String(m._id) === String(meId);
        return (
          <span key={i} className={`rounded-md px-1 font-semibold ${isMe ? 'bg-[#f6e7c4] text-[#7a5410]' : 'bg-[#e6ecf2] text-[#2f4858]'}`}>
            @{displayName(m)}
          </span>
        );
      }
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
};

