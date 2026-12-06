import React, { useRef, useState } from 'react';
import { EmptyState, ErrorNote, Spinner } from '../ui.jsx';
import { displayName, timeAgo } from '../../lib/format.js';

const ACCEPTED_TYPES = '.pdf,.docx,.txt,.md,.csv,.json';

const formatSize = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const fileIcon = (name = '') => {
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'pdf') return 'ri-file-pdf-2-line';
  if (ext === 'docx') return 'ri-file-word-2-line';
  if (ext === 'csv') return 'ri-file-excel-2-line';
  return 'ri-file-text-line';
};

const DocumentsPanel = ({ documents, me, permissions, onUpload, onDelete, onAsk }) => {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const canUpload = permissions['docs:upload'];

  const upload = async (file) => {
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      await onUpload(file);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const remove = async (doc) => {
    setError('');
    setDeleting(doc._id);
    try {
      await onDelete(doc);
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <p className="text-sm text-[var(--text-body)]">
        Files shared here become the room&apos;s knowledge base. <span className="font-semibold text-[var(--accent)]">@ai</span> searches them and cites the page it used.
      </p>

      {canUpload ? (
        <>
          <input ref={inputRef} type="file" accept={ACCEPTED_TYPES} className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; upload(f); }} />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); upload(e.dataTransfer.files?.[0]); }}
            className={`mt-3 flex w-full flex-col items-center gap-1 rounded-2xl border-2 border-dashed px-4 py-5 text-sm transition disabled:cursor-wait
              ${dragging ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[#b9cfc3] bg-white/60 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/50'}`}
          >
            {uploading ? <Spinner /> : <i className="ri-upload-cloud-2-line text-2xl text-[var(--accent)]" />}
            <span className="font-semibold text-[var(--accent-strong)]">{uploading ? 'Reading and indexing…' : 'Upload or drop a file'}</span>
            <span className="text-xs text-[var(--text-muted)]">PDF, Word, TXT, Markdown, CSV or JSON · up to 10 MB</span>
          </button>
        </>
      ) : null}

      <div className="mt-2"><ErrorNote>{error}</ErrorNote></div>

      {documents.length === 0 ? (
        <EmptyState icon="ri-folder-open-line" title="No documents yet"
          text={canUpload ? 'Upload specs, notes or reports so the assistant can answer from them.' : 'Members can upload files for the assistant to use.'} />
      ) : (
        <ul className="mt-3 space-y-2">
          {documents.map((doc) => {
            const canDelete = permissions['docs:moderate'] || (canUpload && String(doc.uploadedBy?._id || doc.uploadedBy) === String(me?._id));
            return (
              <li key={doc._id} className="group flex items-center gap-3 rounded-2xl border border-[var(--border-soft)] bg-white/80 p-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-xl text-[var(--accent)]">
                  <i className={fileIcon(doc.filename)} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--text-strong)]" title={doc.filename}>{doc.filename}</p>
                  <p className="truncate text-xs text-[var(--text-muted)]">
                    {doc.pageCount ? `${doc.pageCount} pages · ` : ''}{formatSize(doc.size)}
                    {doc.uploadedBy?.email ? ` · ${displayName(doc.uploadedBy)}` : ''}{doc.createdAt ? ` · ${timeAgo(doc.createdAt)}` : ''}
                  </p>
                </div>
                {permissions['chat:send'] ? (
                  <button type="button" title="Ask AI about this file" onClick={() => onAsk(doc)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--accent)] hover:bg-[var(--accent-soft)]">
                    <i className="ri-sparkling-2-line" />
                  </button>
                ) : null}
                {canDelete ? (
                  <button type="button" title="Delete document" disabled={deleting === doc._id} onClick={() => remove(doc)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--danger-strong)] hover:bg-[rgba(248,223,219,0.7)]">
                    {deleting === doc._id ? <Spinner className="h-4 w-4" /> : <i className="ri-delete-bin-6-line" />}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default DocumentsPanel;
