import React, { useContext, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from '../config/axios.js';
import UserContext from '../context/user.context.jsx';
import { Avatar, Button, ErrorNote, Modal, RoleBadge, Spinner } from '../components/ui.jsx';
import { apiError, displayName, timeAgo } from '../lib/format.js';

const FILTERS = [
  { id: 'all', label: 'All rooms' },
  { id: 'owned', label: 'Owned by me' },
  { id: 'shared', label: 'Shared with me' },
];

const Home = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, setUser } = useContext(UserContext);
  const [projects, setProjects] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(location.state?.notice || '');
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState('all');
  const [modal, setModal] = useState(null);
  const deferredSearchTerm = useDeferredValue(searchTerm);

  // Came here from an invite link before signing in: continue to the invite.
  useEffect(() => {
    const pending = localStorage.getItem('pendingInvite');
    if (pending) navigate(`/join/${pending}`, { replace: true });
  }, [navigate]);

  useEffect(() => {
    if (notice) {
      window.history.replaceState({}, '');
      const t = setTimeout(() => setNotice(''), 5000);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [notice]);

  useEffect(() => {
    const loadProjects = async () => {
      try {
        setIsLoading(true);
        const res = await axios.get('/projects/all', {
          params: deferredSearchTerm.trim() ? { search: deferredSearchTerm.trim() } : undefined,
        });
        setProjects(res.data.projects || []);
        setError('');
      } catch (err) {
        if (err.response?.status === 401) {
          localStorage.removeItem('token');
          setUser(null);
          navigate('/login');
          return;
        }
        setError(apiError(err, 'Could not load projects right now.'));
      } finally {
        setIsLoading(false);
      }
    };
    loadProjects();
  }, [deferredSearchTerm, navigate, setUser]);

  const visible = projects.filter((p) => (filter === 'owned' ? p.myRole === 'owner' : filter === 'shared' ? p.myRole !== 'owner' : true));

  const stats = useMemo(() => {
    const people = new Set();
    projects.forEach((p) => p.users?.forEach((u) => people.add(u._id)));
    people.delete(user?._id);
    return [
      { label: 'Rooms', value: projects.length, icon: 'ri-layout-grid-line' },
      { label: 'Teammates', value: people.size, icon: 'ri-team-line' },
      { label: 'Open tasks', value: projects.reduce((n, p) => n + (p.openTasks || 0), 0), icon: 'ri-checkbox-multiple-line' },
      { label: 'Rooms you own', value: projects.filter((p) => p.myRole === 'owner').length, icon: 'ri-vip-crown-2-line' },
    ];
  }, [projects, user]);

  const handleLogout = async () => {
    try {
      await axios.get('/users/logout');
    } catch {
      // ignore: the token is cleared locally either way
    } finally {
      localStorage.removeItem('token');
      setUser(null);
      navigate('/login');
    }
  };

  return (
    <div className="min-h-screen">
      {/* top bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-soft)] bg-[#fffdf8]/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)] text-white"><i className="ri-sparkling-2-fill text-lg" /></div>
          <div className="mr-auto">
            <p className="text-lg font-bold leading-tight text-[var(--text-strong)]">CooWork AI</p>
            <p className="text-xs text-[var(--text-muted)]">Team rooms with an AI teammate</p>
          </div>
          <Button variant="secondary" className="hidden sm:inline-flex" onClick={() => setModal('join')}><i className="ri-link" />Join with link</Button>
          <Button onClick={() => setModal('create')}><i className="ri-add-line" /><span className="hidden sm:inline">New room</span></Button>
          <div className="relative">
            <button type="button" onClick={() => setModal(modal === 'menu' ? null : 'menu')} aria-label="Account menu" className="rounded-full ring-offset-2 hover:ring-2 hover:ring-[var(--accent-soft)]">
              <Avatar user={user} size={40} />
            </button>
            {modal === 'menu' ? (
              <div className="absolute right-0 top-12 w-64 overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-white shadow-xl">
                <div className="border-b border-[var(--border-soft)] px-4 py-3">
                  <p className="truncate font-semibold text-[var(--text-strong)]">{displayName(user)}</p>
                  <p className="truncate text-xs text-[var(--text-muted)]">{user?.email}</p>
                </div>
                <button type="button" onClick={() => setModal('profile')} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-black/[0.03]"><i className="ri-user-settings-line" />Edit profile</button>
                <button type="button" onClick={() => setModal('join')} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-black/[0.03] sm:hidden"><i className="ri-link" />Join with link</button>
                <button type="button" onClick={handleLogout} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-[var(--danger-strong)] hover:bg-black/[0.03]"><i className="ri-logout-box-r-line" />Log out</button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {notice ? (
          <div role="status" className="mb-4 flex items-center gap-2 rounded-2xl bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent-strong)]">
            <i className="ri-information-line" />{notice}
          </div>
        ) : null}

        <section className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold sm:text-4xl">Hi {displayName(user)} 👋</h1>
          <p className="text-[var(--text-body)]">Pick up where your teams left off, or start a new room.</p>
        </section>

        <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="mesh-card flex items-center gap-4 rounded-[22px] border border-[var(--border-soft)] p-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-xl text-[var(--accent)]"><i className={s.icon} /></div>
              <div>
                <p className="text-2xl font-bold leading-tight text-[var(--text-strong)]">{s.value}</p>
                <p className="text-xs uppercase tracking-wider text-[var(--text-muted)]">{s.label}</p>
              </div>
            </div>
          ))}
        </section>

        <section className="mt-8">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex gap-1 rounded-xl bg-black/[0.04] p-1 text-sm font-semibold">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" onClick={() => setFilter(f.id)}
                  className={`rounded-lg px-3 py-1.5 transition ${filter === f.id ? 'bg-white text-[var(--text-strong)] shadow-sm' : 'text-[var(--text-muted)]'}`}>{f.label}</button>
              ))}
            </div>
            <div className="field-shell flex w-full items-center gap-2 rounded-xl px-3 py-2 md:max-w-sm">
              <i className="ri-search-line text-[var(--text-muted)]" />
              <input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search rooms by name or description" className="w-full bg-transparent outline-none" />
            </div>
          </div>

          <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>

          {isLoading ? (
            <div className="flex justify-center py-16"><Spinner className="h-10 w-10 border-4" /></div>
          ) : visible.length === 0 ? (
            <div className="glass-panel mt-4 rounded-[28px] p-10 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--accent-soft)] text-3xl text-[var(--accent)]"><i className="ri-layout-grid-line" /></div>
              <h3 className="mt-5 text-2xl font-bold">
                {searchTerm.trim() ? 'No rooms match your search' : filter === 'shared' ? 'No one has shared a room with you yet' : 'Create your first room'}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-muted)]">
                A room is a shared space for one project or team: chat, tasks, documents and an AI assistant that knows your files.
              </p>
              {!searchTerm.trim() ? (
                <div className="mt-6 flex justify-center gap-2">
                  <Button onClick={() => setModal('create')}><i className="ri-add-line" />New room</Button>
                  <Button variant="secondary" onClick={() => setModal('join')}><i className="ri-link" />Join with link</Button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((p) => (
                <button key={p._id} type="button" onClick={() => navigate(`/project/${p._id}`)}
                  className="mesh-card group flex flex-col rounded-[24px] border border-[var(--border-soft)] p-5 text-left shadow-[0_12px_30px_rgba(38,48,40,0.06)] transition hover:-translate-y-0.5 hover:shadow-[0_20px_44px_rgba(38,48,40,0.12)]">
                  <div className="flex items-start gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)] text-xl font-bold text-white">{p.name[0]?.toUpperCase()}</div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-lg font-bold capitalize">{p.name}</h3>
                      <p className="truncate text-sm text-[var(--text-muted)]">{p.description || 'No description'}</p>
                    </div>
                    <RoleBadge role={p.myRole} small />
                  </div>

                  <div className="mt-4 min-h-[44px] rounded-xl bg-white/70 px-3 py-2 text-sm">
                    {p.lastMessage ? (
                      <p className="line-clamp-2 text-[var(--text-body)]">
                        {p.lastMessage.who ? <b className="text-[var(--text-strong)]">{p.lastMessage.who}: </b> : <i className="ri-information-line mr-1 text-[var(--text-muted)]" />}
                        {p.lastMessage.text}
                      </p>
                    ) : <p className="text-[var(--text-muted)]">No messages yet</p>}
                  </div>

                  <div className="mt-4 flex items-center gap-3 text-xs text-[var(--text-muted)]">
                    <div className="flex -space-x-2">
                      {(p.users || []).slice(0, 4).map((m) => <Avatar key={m._id} user={m} size={26} />)}
                      {(p.users?.length || 0) > 4 ? <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[#f0e2c7] text-[10px] font-bold text-[var(--accent-strong)] ring-2 ring-white">+{p.users.length - 4}</span> : null}
                    </div>
                    <span>{p.users?.length || 0} people</span>
                    {p.openTasks ? <span><i className="ri-checkbox-multiple-line" /> {p.openTasks} open</span> : null}
                    <span className="ml-auto">{timeAgo(p.lastMessage?.at || p.lastActivityAt)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {modal === 'menu' ? <div className="fixed inset-0 z-20" onClick={() => setModal(null)} /> : null}
      {modal === 'create' ? <CreateRoomModal onClose={() => setModal(null)} onCreated={(p) => navigate(`/project/${p._id}`)} /> : null}
      {modal === 'join' ? <JoinLinkModal onClose={() => setModal(null)} onCode={(code) => navigate(`/join/${code}`)} /> : null}
      {modal === 'profile' ? <ProfileModal user={user} onClose={() => setModal(null)} onSaved={(u) => setUser((prev) => ({ ...prev, ...u }))} /> : null}
    </div>
  );
};

const CreateRoomModal = ({ onClose, onCreated }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) { setError('Room name is required.'); return; }
    setSaving(true);
    setError('');
    try {
      const res = await axios.post('/projects/create', { name: name.trim(), description: description.trim() });
      onCreated(res.data);
    } catch (err) {
      setError(apiError(err, 'Failed to create the room.'));
      setSaving(false);
    }
  };

  return (
    <Modal title="New room" subtitle="One room per project, team or client" icon="ri-add-box-line" onClose={onClose}>
      <form onSubmit={submit}>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-[var(--text-strong)]">Room name</span>
          <input autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Spring launch" className="field-shell w-full rounded-xl px-3 py-2.5 outline-none" />
        </label>
        <label className="mt-4 block">
          <span className="mb-1 block text-sm font-medium text-[var(--text-strong)]">Description <span className="font-normal text-[var(--text-muted)]">(optional)</span></span>
          <textarea value={description} maxLength={500} rows={3} onChange={(e) => setDescription(e.target.value)} placeholder="What is this room for?" className="field-shell w-full resize-none rounded-xl px-3 py-2.5 outline-none" />
        </label>
        <p className="mt-2 text-xs text-[var(--text-muted)]">You will be the owner. Add people or share an invite link from inside the room.</p>
        <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? <Spinner className="h-4 w-4" /> : null}Create room</Button>
        </div>
      </form>
    </Modal>
  );
};

const JoinLinkModal = ({ onClose, onCode }) => {
  const [value, setValue] = useState('');
  const code = value.trim().split('/join/').pop().split(/[?#/]/)[0];
  return (
    <Modal title="Join with an invite link" icon="ri-link" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (code) onCode(code); }}>
        <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="Paste the invite link or code" className="field-shell w-full rounded-xl px-3 py-2.5 outline-none" />
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!code}>Continue</Button>
        </div>
      </form>
    </Modal>
  );
};

const ProfileModal = ({ user, onClose, onSaved }) => {
  const [name, setName] = useState(user?.name || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await axios.patch('/users/profile', { name: name.trim() });
      onSaved(res.data.user);
      onClose();
    } catch (err) {
      setError(apiError(err, 'Could not save your profile'));
      setSaving(false);
    }
  };
  return (
    <Modal title="Your profile" icon="ri-user-settings-line" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={saving} onClick={save}>{saving ? <Spinner className="h-4 w-4" /> : null}Save</Button></>}>
      <div className="flex items-center gap-4">
        <Avatar user={{ ...user, name }} size={56} />
        <div className="min-w-0"><p className="truncate font-semibold">{displayName({ ...user, name })}</p><p className="truncate text-sm text-[var(--text-muted)]">{user?.email}</p></div>
      </div>
      <label className="mt-5 block">
        <span className="mb-1 block text-sm font-medium text-[var(--text-strong)]">Display name</span>
        <input autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="How teammates see you" className="field-shell w-full rounded-xl px-3 py-2.5 outline-none" />
      </label>
      <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>
    </Modal>
  );
};

export default Home;
