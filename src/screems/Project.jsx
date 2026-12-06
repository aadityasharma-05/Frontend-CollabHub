import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from '../config/axios.js';
import { initializeSocket } from '../config/socket.js';
import UserContext from '../context/user.context.jsx';
import ChatPanel from '../components/room/ChatPanel.jsx';
import MembersPanel from '../components/room/MembersPanel.jsx';
import TasksPanel from '../components/room/TasksPanel.jsx';
import DocumentsPanel from '../components/room/DocumentsPanel.jsx';
import PinnedPanel from '../components/room/PinnedPanel.jsx';
import {
  AddMembersModal, CatchUpModal, ExtractTasksModal, InviteModal, MessageTaskModal, SearchModal, SettingsModal,
} from '../components/room/RoomModals.jsx';
import { Avatar, Button, RoleBadge, Spinner } from '../components/ui.jsx';
import { apiError, displayName } from '../lib/format.js';

const PAGE = 50;

const upsertBy = (list, item, key = '_id') => {
  const i = list.findIndex((x) => x[key] === item[key]);
  if (i === -1) return [...list, item];
  const next = list.slice();
  next[i] = item;
  return next;
};

const Project = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { user, setUser } = useContext(UserContext);

  const [project, setProject] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [pinned, setPinned] = useState([]);
  const [online, setOnline] = useState(new Set());
  const [typing, setTyping] = useState({});
  const [aiThinking, setAiThinking] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [connected, setConnected] = useState(true);
  const [tab, setTab] = useState('members');
  const [panelOpen, setPanelOpen] = useState(false); // sidebar on small screens
  const [modal, setModal] = useState(null); // { type, data }
  const [highlightId, setHighlightId] = useState(null);
  const [toast, setToast] = useState('');

  const socketRef = useRef(null);
  const composerRef = useRef(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  const notify = useCallback((text) => {
    setToast(text);
    setTimeout(() => setToast(''), 3200);
  }, []);

  const leaveRoom = useCallback((text) => {
    navigate('/', { replace: true, state: { notice: text } });
  }, [navigate]);

  // ---------------------------------------------------------------- loading

  const loadProject = useCallback(async () => {
    try {
      const res = await axios.get(`/projects/get-project/${projectId}`);
      setProject(res.data.project);
      setLoadError('');
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem('token');
        setUser(null);
        navigate('/login');
        return;
      }
      setLoadError(apiError(err, 'Could not open this room'));
    }
  }, [projectId, navigate, setUser]);

  const loadMessages = useCallback(async () => {
    const res = await axios.get(`/chat/${projectId}`, { params: { limit: PAGE } });
    setMessages(res.data.messages || []);
    setHasMore(Boolean(res.data.hasMore));
  }, [projectId]);

  const loadPinned = useCallback(async () => {
    const res = await axios.get(`/chat/${projectId}/pinned`);
    setPinned(res.data.messages || []);
  }, [projectId]);

  useEffect(() => {
    setProject(null);
    setMessages([]);
    loadProject();
    loadMessages().catch(() => {});
    loadPinned().catch(() => {});
    axios.get(`/documents/${projectId}`).then((r) => setDocuments(r.data.documents || [])).catch(() => {});
    axios.get(`/tasks/${projectId}`).then((r) => setTasks(r.data.tasks || [])).catch(() => {});
    axios.get(`/ai/${projectId}/status`).then((r) => setAiEnabled(Boolean(r.data.enabled))).catch(() => setAiEnabled(false));
  }, [projectId, loadProject, loadMessages, loadPinned]);

  const loadOlder = useCallback(async () => {
    if (loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    try {
      const skip = messagesRef.current.filter((m) => !m.pending && !m.ephemeral).length;
      const res = await axios.get(`/chat/${projectId}`, { params: { limit: PAGE, skip } });
      setMessages((prev) => [...(res.data.messages || []).filter((m) => !prev.some((p) => p._id === m._id)), ...prev]);
      setHasMore(Boolean(res.data.hasMore));
    } finally {
      setLoadingOlder(false);
    }
  }, [projectId, hasMore, loadingOlder]);

  // ---------------------------------------------------------------- realtime

  useEffect(() => {
    if (!user) return undefined;
    const socket = initializeSocket(projectId);
    socketRef.current = socket;
    let wasConnected = false;

    socket.on('connect', () => {
      setConnected(true);
      if (wasConnected) { loadMessages().catch(() => {}); loadProject(); } // catch up after a reconnect
      wasConnected = true;
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (err) => {
      setConnected(false);
      if (/Project not found/.test(err.message)) leaveRoom('You no longer have access to that room.');
    });

    socket.on('project-message', (msg) => {
      setMessages((prev) => {
        if (msg.clientId) {
          const i = prev.findIndex((m) => m._id === msg.clientId);
          if (i !== -1) {
            const next = prev.slice();
            next[i] = msg;
            return next;
          }
        }
        return prev.some((m) => m._id === msg._id) ? prev : [...prev, msg];
      });
      if (msg.sender?._id) setTyping((t) => { const n = { ...t }; delete n[msg.sender._id]; return n; });
    });
    socket.on('message-updated', (msg) => {
      setMessages((prev) => prev.map((m) => (m._id === msg._id ? msg : m)));
      setPinned((prev) => {
        const without = prev.filter((m) => m._id !== msg._id);
        return msg.pinned && !msg.deleted ? [msg, ...without] : without;
      });
    });
    socket.on('message-error', ({ clientId, error }) => {
      if (clientId) setMessages((prev) => prev.map((m) => (m._id === clientId ? { ...m, pending: false, failed: true, error } : m)));
      else notify(error);
    });
    socket.on('chat-cleared', ({ notice }) => { setMessages(notice ? [notice] : []); setPinned([]); setHasMore(false); });
    socket.on('typing', ({ user: u, isTyping }) => {
      setTyping((t) => {
        const n = { ...t };
        if (isTyping) n[u._id] = { ...u, at: Date.now() }; else delete n[u._id];
        return n;
      });
    });
    socket.on('presence', ({ online: list }) => setOnline(new Set(list.map((u) => u._id))));
    socket.on('ai-thinking', ({ active }) => setAiThinking(active));
    socket.on('documents-updated', () => {
      axios.get(`/documents/${projectId}`).then((r) => setDocuments(r.data.documents || [])).catch(() => {});
    });
    socket.on('tasks-updated', (evt) => {
      if (evt.action === 'created') setTasks((prev) => [...evt.tasks.filter((t) => !prev.some((p) => p._id === t._id)), ...prev]);
      if (evt.action === 'updated') setTasks((prev) => prev.map((t) => (t._id === evt.task._id ? evt.task : t)));
      if (evt.action === 'deleted') setTasks((prev) => prev.filter((t) => t._id !== evt.taskId));
    });
    socket.on('room-updated', () => loadProject());
    socket.on('room-deleted', () => leaveRoom('This room was deleted by its owner.'));
    socket.on('removed-from-room', () => leaveRoom('You were removed from that room.'));

    return () => socket.disconnect();
  }, [projectId, user, loadMessages, loadProject, leaveRoom, notify]);

  // Clear stale typing indicators (e.g. someone closed the tab mid-sentence).
  useEffect(() => {
    const t = setInterval(() => setTyping((prev) => {
      const fresh = Object.fromEntries(Object.entries(prev).filter(([, u]) => Date.now() - u.at < 6000));
      return Object.keys(fresh).length === Object.keys(prev).length ? prev : fresh;
    }), 2000);
    return () => clearInterval(t);
  }, []);

  // ---------------------------------------------------------------- actions

  const sendMessage = useCallback((text, replyTo) => {
    const clientId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setMessages((prev) => [...prev, {
      _id: clientId,
      type: 'user',
      pending: true,
      message: text,
      sender: { _id: user._id, email: user.email, name: user.name },
      replyTo: replyTo ? { messageId: replyTo._id, senderLabel: replyTo.type === 'ai' ? 'AI Assistant' : displayName(replyTo.sender), snippet: replyTo.message.slice(0, 140) } : null,
      reactions: [],
      timestamp: new Date().toISOString(),
    }]);
    socketRef.current?.emit('project-message', { message: text, clientId, replyTo: replyTo?._id });
  }, [user]);

  const call = useCallback(async (fn, fallback) => {
    try {
      return await fn();
    } catch (err) {
      notify(apiError(err, fallback));
      return null;
    }
  }, [notify]);

  const applyMessage = (res) => res && setMessages((prev) => prev.map((m) => (m._id === res.data.message._id ? res.data.message : m)));
  const onReact = useCallback(async (msg, emoji) => applyMessage(await call(() => axios.post(`/chat/${projectId}/messages/${msg._id}/reactions`, { emoji }), 'Could not react')), [projectId, call]);
  const onEdit = useCallback(async (msg, text) => applyMessage(await call(() => axios.patch(`/chat/${projectId}/messages/${msg._id}`, { message: text }), 'Could not edit the message')), [projectId, call]);
  const onDelete = useCallback(async (msg) => {
    if (!window.confirm('Delete this message for everyone?')) return;
    applyMessage(await call(() => axios.delete(`/chat/${projectId}/messages/${msg._id}`), 'Could not delete the message'));
  }, [projectId, call]);
  const onPin = useCallback(async (msg, value) => {
    const res = await call(() => axios.put(`/chat/${projectId}/messages/${msg._id}/pin`, { pinned: value }), 'Could not pin the message');
    if (res) {
      applyMessage(res);
      setPinned((prev) => (value ? [res.data.message, ...prev.filter((m) => m._id !== msg._id)] : prev.filter((m) => m._id !== msg._id)));
    }
  }, [projectId, call]);

  const onRewrite = useCallback(async (text, tone) => {
    try {
      const res = await axios.post(`/ai/${projectId}/rewrite`, { text, tone });
      return res.data.text;
    } catch (err) {
      throw new Error(apiError(err, 'AI could not rewrite the message'));
    }
  }, [projectId]);

  const jumpTo = useCallback(async (messageId) => {
    setModal(null);
    let found = messagesRef.current.some((m) => m._id === messageId);
    // Load older pages until the message is on screen (bounded).
    for (let i = 0; !found && i < 10; i += 1) {
      const skip = messagesRef.current.filter((m) => !m.pending && !m.ephemeral).length;
      const res = await axios.get(`/chat/${projectId}`, { params: { limit: 200, skip } });
      const older = res.data.messages || [];
      if (!older.length) break;
      setMessages((prev) => [...older.filter((m) => !prev.some((p) => p._id === m._id)), ...prev]);
      messagesRef.current = [...older, ...messagesRef.current];
      setHasMore(Boolean(res.data.hasMore));
      found = older.some((m) => m._id === messageId);
    }
    if (!found) { notify('That message is no longer available.'); return; }
    setPanelOpen(false);
    setHighlightId(messageId);
    setTimeout(() => setHighlightId(null), 2500);
  }, [projectId, notify]);

  const createTask = useCallback(async (input) => {
    try {
      const res = await axios.post(`/tasks/${projectId}`, input);
      setTasks((prev) => [...res.data.tasks.filter((t) => !prev.some((p) => p._id === t._id)), ...prev]);
    } catch (err) {
      throw new Error(apiError(err, 'Could not add the task'));
    }
  }, [projectId]);
  const updateTask = useCallback(async (task, patch) => {
    setTasks((prev) => prev.map((t) => (t._id === task._id ? { ...t, ...patch, assignee: patch.assignee !== undefined ? project.members.find((m) => m._id === patch.assignee) || null : t.assignee } : t)));
    const res = await call(() => axios.patch(`/tasks/${projectId}/${task._id}`, patch), 'Could not update the task');
    setTasks((prev) => prev.map((t) => (t._id === task._id ? (res ? res.data.task : task) : t)));
  }, [projectId, call, project]);
  const deleteTask = useCallback(async (task) => {
    const res = await call(() => axios.delete(`/tasks/${projectId}/${task._id}`), 'Could not delete the task');
    if (res) setTasks((prev) => prev.filter((t) => t._id !== task._id));
  }, [projectId, call]);
  const tasksCreated = (created) => {
    setTasks((prev) => [...created.filter((t) => !prev.some((p) => p._id === t._id)), ...prev]);
    setTab('tasks');
    notify(`${created.length} task${created.length === 1 ? '' : 's'} added`);
  };

  const uploadDocument = useCallback(async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await axios.post(`/documents/${projectId}`, formData);
      setDocuments((prev) => upsertBy(prev, res.data.document).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
    } catch (err) {
      throw new Error(apiError(err, 'Upload failed. Try a smaller PDF, DOCX or text file.'));
    }
  }, [projectId]);
  const deleteDocument = useCallback(async (doc) => {
    try {
      await axios.delete(`/documents/${projectId}/${doc._id}`);
      setDocuments((prev) => prev.filter((d) => d._id !== doc._id));
    } catch (err) {
      throw new Error(apiError(err, 'Could not delete this document'));
    }
  }, [projectId]);

  const changeRole = async (member, role) => {
    const res = await call(() => axios.patch(`/projects/${projectId}/members/${member._id}`, { role }), 'Could not change the role');
    if (res) setProject(res.data.project);
  };
  const removeMember = async (member) => {
    if (!window.confirm(`Remove ${displayName(member)} from this room?`)) return;
    const res = await call(() => axios.delete(`/projects/${projectId}/members/${member._id}`), 'Could not remove this person');
    if (res?.data.project) setProject(res.data.project);
  };
  const leave = async () => {
    if (!window.confirm('Leave this room? You will need a new invite to come back.')) return;
    const res = await call(() => axios.delete(`/projects/${projectId}/members/${user._id}`), 'Could not leave the room');
    if (res) leaveRoom('You left the room.');
  };

  // ---------------------------------------------------------------- render

  const typingUsers = useMemo(() => Object.values(typing).filter((u) => u._id !== user?._id), [typing, user]);
  const onlineMembers = useMemo(() => (project?.members || []).filter((m) => online.has(m._id)), [project, online]);
  const openTasks = tasks.filter((t) => t.status !== 'done').length;

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="glass-panel max-w-md rounded-[28px] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--danger-soft)] text-2xl text-[var(--danger-strong)]"><i className="ri-door-closed-line" /></div>
          <h1 className="mt-4 text-2xl font-bold">Can&apos;t open this room</h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">{loadError}. It may have been deleted, or you are no longer a member.</p>
          <Button className="mt-5" onClick={() => navigate('/')}>Back to dashboard</Button>
        </div>
      </div>
    );
  }

  if (!project || !user) {
    return <div className="flex min-h-screen items-center justify-center"><Spinner className="h-10 w-10 border-4" /></div>;
  }

  const perms = project.permissions;
  const TABS = [
    { id: 'members', label: 'People', icon: 'ri-team-line', count: project.members.length },
    { id: 'tasks', label: 'Tasks', icon: 'ri-checkbox-multiple-line', count: openTasks },
    { id: 'docs', label: 'Docs', icon: 'ri-folder-2-line', count: documents.length },
    { id: 'pinned', label: 'Pinned', icon: 'ri-pushpin-2-line', count: pinned.length },
  ];

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden">
      {/* ---------- header ---------- */}
      <header className="z-20 flex shrink-0 items-center gap-2 border-b border-[var(--border-soft)] bg-[#fffdf8]/90 px-2 py-2.5 sm:gap-3 backdrop-blur sm:px-5">
        <button type="button" onClick={() => navigate('/')} aria-label="Back to dashboard" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl text-[var(--text-body)] hover:bg-black/5">
          <i className="ri-arrow-left-line" />
        </button>
        <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-lg font-bold text-white sm:flex">
          {project.name[0]?.toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-lg font-bold capitalize sm:text-xl">{project.name}</h1>
            <span className="hidden sm:inline"><RoleBadge role={project.myRole} small /></span>
          </div>
          <p className="truncate text-xs text-[var(--text-muted)]">
            {connected ? (
              <><span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#2fb36d]" />{onlineMembers.length} online · {project.members.length} members</>
            ) : (
              <><span className="mr-1 inline-block h-2 w-2 animate-pulse rounded-full bg-[#d9a13a]" />Reconnecting…</>
            )}
            {project.description ? <span className="hidden md:inline"> · {project.description}</span> : null}
          </p>
        </div>

        <div className="hidden -space-x-2 lg:flex">
          {onlineMembers.slice(0, 5).map((m) => <Avatar key={m._id} user={m} size={30} online />)}
        </div>

        <div className="flex items-center gap-1">
          {aiEnabled ? (
            <span className="hidden sm:inline-flex">
              <Button variant="soft" className="!px-3" onClick={() => setModal({ type: 'catchup' })}>
                <i className="ri-sparkling-2-line" /><span className="hidden md:inline">Catch me up</span>
              </Button>
            </span>
          ) : null}
          <button type="button" title="Search messages" aria-label="Search messages" onClick={() => setModal({ type: 'search' })} className="flex h-10 w-10 items-center justify-center rounded-xl text-lg text-[var(--text-body)] hover:bg-black/5">
            <i className="ri-search-line" />
          </button>
          {perms['invite:manage'] ? (
            <button type="button" title="Invite people" aria-label="Invite people" onClick={() => setModal({ type: 'invite' })} className="hidden h-10 w-10 sm:flex items-center justify-center rounded-xl text-lg text-[var(--text-body)] hover:bg-black/5">
              <i className="ri-user-add-line" />
            </button>
          ) : null}
          <button type="button" title="Room settings" aria-label="Room settings" onClick={() => setModal({ type: 'settings' })} className="flex h-10 w-10 items-center justify-center rounded-xl text-lg text-[var(--text-body)] hover:bg-black/5">
            <i className="ri-settings-4-line" />
          </button>
          <button type="button" aria-label="Show room panel" onClick={() => setPanelOpen((v) => !v)} className="flex h-10 w-10 items-center justify-center rounded-xl text-lg text-[var(--text-body)] hover:bg-black/5 lg:hidden">
            <i className={panelOpen ? 'ri-close-line' : 'ri-layout-right-line'} />
          </button>
        </div>
      </header>

      {pinned.length ? (
        <button type="button" onClick={() => jumpTo(pinned[0]._id)} className="flex shrink-0 items-center gap-2 border-b border-[var(--border-soft)] bg-[#fff8e8] px-4 py-1.5 text-left text-xs text-[#7a5410] hover:bg-[#fff2d4] sm:px-6">
          <i className="ri-pushpin-2-fill" />
          <span className="font-semibold">Pinned:</span>
          <span className="truncate">{pinned[0].message}</span>
          {pinned.length > 1 ? <span className="ml-auto shrink-0 font-semibold">+{pinned.length - 1} more</span> : null}
        </button>
      ) : null}

      {/* ---------- body ---------- */}
      <div className="relative flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col bg-[#fffdf8]/60">
          <ChatPanel
            messages={messages}
            me={user}
            members={project.members}
            permissions={perms}
            online={online}
            hasMore={hasMore}
            loadingOlder={loadingOlder}
            onLoadOlder={loadOlder}
            typingUsers={typingUsers}
            aiThinking={aiThinking}
            aiEnabled={aiEnabled}
            highlightId={highlightId}
            onSend={sendMessage}
            onTyping={(v) => socketRef.current?.emit('typing', { isTyping: v })}
            onReact={onReact}
            onEdit={onEdit}
            onDelete={onDelete}
            onPin={onPin}
            onMakeTask={(msg) => setModal({ type: 'msgtask', data: msg })}
            onRewrite={onRewrite}
            onJumpTo={jumpTo}
            composerRef={composerRef}
          />
        </main>

        {panelOpen ? <div className="absolute inset-0 z-20 bg-black/20 lg:hidden" onClick={() => setPanelOpen(false)} /> : null}
        <aside className={`absolute inset-y-0 right-0 z-30 flex w-[min(400px,92vw)] flex-col border-l border-[var(--border-soft)] bg-[#faf7f0] shadow-2xl transition-transform lg:static lg:w-[380px] lg:translate-x-0 lg:shadow-none ${panelOpen ? 'translate-x-0' : 'translate-x-full'}`}>
          <nav className="flex shrink-0 gap-1 border-b border-[var(--border-soft)] p-2" aria-label="Room panels">
            {TABS.map((t) => (
              <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-current={tab === t.id}
                className={`flex flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-2 text-xs font-semibold transition ${tab === t.id ? 'bg-white text-[var(--accent-strong)] shadow-sm' : 'text-[var(--text-muted)] hover:bg-white/60'}`}>
                <span className="relative text-lg">
                  <i className={t.icon} />
                  {t.count ? <span className="absolute -right-3 -top-1 rounded-full bg-[var(--accent)] px-1.5 text-[10px] leading-4 text-white">{t.count}</span> : null}
                </span>
                {t.label}
              </button>
            ))}
          </nav>
          <div className="soft-scrollbar min-h-0 flex-1 overflow-y-auto p-4">
            {tab === 'members' ? (
              <MembersPanel project={project} me={user} online={online}
                onAdd={() => setModal({ type: 'add' })}
                onInvite={() => setModal({ type: 'invite' })}
                onChangeRole={changeRole}
                onRemove={removeMember}
                onLeave={leave}
                onMention={perms['chat:send'] ? (m) => { composerRef.current?.prefill(`@${m.email.split('@')[0]} `); setPanelOpen(false); } : null} />
            ) : tab === 'tasks' ? (
              <TasksPanel tasks={tasks} members={project.members} me={user} permissions={perms} aiEnabled={aiEnabled}
                onCreate={createTask} onUpdate={updateTask} onDelete={deleteTask} onExtract={() => setModal({ type: 'extract' })} />
            ) : tab === 'docs' ? (
              <DocumentsPanel documents={documents} me={user} permissions={perms} onUpload={uploadDocument} onDelete={deleteDocument}
                onAsk={(doc) => { composerRef.current?.prefill(`@ai what are the key points in ${doc.filename}?`); setPanelOpen(false); }} />
            ) : (
              <PinnedPanel pinned={pinned} members={project.members} me={user} permissions={perms}
                onJump={(m) => jumpTo(m._id)} onUnpin={(m) => onPin(m, false)} />
            )}
          </div>
        </aside>
      </div>

      {/* ---------- modals ---------- */}
      {modal?.type === 'add' ? <AddMembersModal project={project} onClose={() => setModal(null)} onAdded={(p) => { setProject(p); notify('People added'); }} /> : null}
      {modal?.type === 'invite' ? <InviteModal project={project} onClose={() => setModal(null)} onUpdated={setProject} /> : null}
      {modal?.type === 'settings' ? (
        <SettingsModal project={project} me={user} onClose={() => setModal(null)} onUpdated={setProject}
          onDeleted={() => leaveRoom('Room deleted.')} onLeft={() => leaveRoom('You left the room.')}
          onCleared={() => { setModal(null); notify('Chat cleared'); }} />
      ) : null}
      {modal?.type === 'catchup' ? <CatchUpModal projectId={projectId} onClose={() => setModal(null)} /> : null}
      {modal?.type === 'extract' ? <ExtractTasksModal project={project} onClose={() => setModal(null)} onCreated={tasksCreated} /> : null}
      {modal?.type === 'msgtask' ? <MessageTaskModal project={project} message={modal.data} onClose={() => setModal(null)} onCreated={tasksCreated} /> : null}
      {modal?.type === 'search' ? <SearchModal project={project} me={user} onClose={() => setModal(null)} onJump={(m) => jumpTo(m._id)} /> : null}

      {toast ? (
        <div role="status" className="fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-[#1e2b23] px-4 py-2 text-sm text-white shadow-xl">{toast}</div>
      ) : null}
    </div>
  );
};

export default Project;
