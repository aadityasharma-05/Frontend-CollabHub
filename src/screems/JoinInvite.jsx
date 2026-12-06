import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from '../config/axios.js';
import { Button, RoleBadge, Spinner } from '../components/ui.jsx';
import { apiError } from '../lib/format.js';

const JoinInvite = () => {
  const { code } = useParams();
  const navigate = useNavigate();
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    localStorage.removeItem('pendingInvite');
    axios.get(`/projects/invite/${encodeURIComponent(code)}`)
      .then((res) => {
        if (res.data.alreadyMember) navigate(`/project/${res.data.projectId}`, { replace: true });
        else setPreview(res.data);
      })
      .catch((err) => setError(apiError(err, 'This invite link is not valid')));
  }, [code, navigate]);

  const join = async () => {
    setJoining(true);
    try {
      const res = await axios.post(`/projects/invite/${encodeURIComponent(code)}/join`);
      navigate(`/project/${res.data.projectId}`, { replace: true });
    } catch (err) {
      setError(apiError(err, 'Could not join this room'));
      setJoining(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="glass-panel w-full max-w-md rounded-[30px] p-8 text-center">
        {error ? (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--danger-soft)] text-2xl text-[var(--danger-strong)]"><i className="ri-link-unlink" /></div>
            <h1 className="mt-4 text-2xl font-bold">Invite link not available</h1>
            <p className="mt-2 text-sm text-[var(--text-muted)]">{error}. Ask the person who invited you for a new link.</p>
            <Button className="mt-6" onClick={() => navigate('/')}>Go to dashboard</Button>
          </>
        ) : !preview ? (
          <div className="flex items-center justify-center gap-3 py-10 text-sm text-[var(--text-muted)]"><Spinner />Checking invite…</div>
        ) : (
          <>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--accent)] text-2xl font-bold text-white">
              {preview.name[0]?.toUpperCase()}
            </div>
            <p className="mt-5 text-sm uppercase tracking-[0.25em] text-[var(--text-muted)]">You are invited to</p>
            <h1 className="mt-1 text-3xl font-bold capitalize">{preview.name}</h1>
            {preview.description ? <p className="mt-2 text-sm text-[var(--text-body)]">{preview.description}</p> : null}
            <div className="mt-4 flex items-center justify-center gap-3 text-sm text-[var(--text-muted)]">
              <span><i className="ri-team-line" /> {preview.memberCount} member{preview.memberCount === 1 ? '' : 's'}</span>
              <span>·</span>
              <span>Owner: {preview.owner}</span>
            </div>
            <div className="mt-4 flex items-center justify-center gap-2 text-sm">You will join as <RoleBadge role={preview.role} small /></div>
            <div className="mt-7 flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => navigate('/')}>Not now</Button>
              <Button className="flex-1" disabled={joining} onClick={join}>{joining ? <Spinner className="h-4 w-4" /> : <i className="ri-login-box-line" />}Join room</Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default JoinInvite;
