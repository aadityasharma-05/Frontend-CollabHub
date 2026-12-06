// Shared, framework-free helpers for names, times, roles and errors.

export const displayName = (u) => (u?.name?.trim() ? u.name.trim() : u?.email?.split('@')[0] || 'Someone');

export const initials = (u) => {
  const n = displayName(u);
  const parts = n.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase();
};

const AVATAR_COLORS = ['#1f6b52', '#2f4858', '#b0623c', '#6b4f9e', '#2e7d9a', '#8a6d1f', '#9c3d54', '#3d7a3a'];
export const colorFor = (key = '') => {
  let h = 0;
  for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
};

export const timeOf = (d) => new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export const dayLabel = (d) => {
  const date = new Date(d);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
};

export const timeAgo = (d) => {
  if (!d) return '';
  const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric' });
};

export const apiError = (err, fallback = 'Something went wrong') =>
  err?.response?.data?.error || err?.response?.data?.message || err?.response?.data?.errors?.[0]?.msg || fallback;

export const ROLE_META = {
  owner: { label: 'Owner', icon: 'ri-vip-crown-2-line', className: 'bg-[#f6e7c4] text-[#7a5410]' },
  admin: { label: 'Admin', icon: 'ri-shield-star-line', className: 'bg-[#dcefe4] text-[#154837]' },
  member: { label: 'Member', icon: 'ri-user-line', className: 'bg-[#e6ecf2] text-[#2f4858]' },
  viewer: { label: 'Viewer', icon: 'ri-eye-line', className: 'bg-[#efe9f5] text-[#5b437f]' },
};

export const ROLE_HELP = {
  admin: 'Manage people, invites, room details, pins and any message',
  member: 'Chat, react, upload documents and manage tasks',
  viewer: 'Read-only: can follow the room but not post',
};

export const mentionsUser = (text = '', user) => {
  if (!user) return false;
  const t = text.toLowerCase();
  const handles = [user.email, user.email.split('@')[0], user.name?.toLowerCase().replace(/\s+/g, '')].filter(Boolean);
  return handles.some((h) => t.includes(`@${h.toLowerCase()}`));
};
