'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { notify } from '../lib/feedback';
import { describeChanges } from '../lib/diff';

const fmt = (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const short = (s, n = 160) => {
  const t = (s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

const label = (r) =>
  r.action === 'baseline'
    ? 'Existing note when history started'
    : r.action === 'created'
    ? 'Created'
    : r.action === 'restored'
    ? `Restored from version ${r.restored_from}`
    : r.action === 'deleted'
    ? 'Deleted'
    : 'Edited';

function summary(v) {
  const b = v.blocks || [];
  const t = b.filter((x) => x.t === 'text').length;
  const i = b.filter((x) => x.t === 'img').length;
  const m = b.filter((x) => x.t === 'vid').length;
  const parts = [t === 1 ? '1 saved reply' : `${t} saved replies`];
  if (i) parts.push(i === 1 ? '1 image' : `${i} images`);
  if (m) parts.push(m === 1 ? '1 video' : `${m} videos`);
  return parts.join(', ');
}

const Was = ({ children }) => <span className="from">{short(children)}</span>;
const Now = ({ children }) => <span className="to">{short(children)}</span>;

function Change({ c }) {
  switch (c.kind) {
    case 'title':
      return (
        <>
          Title changed from <Was>{c.from}</Was> to <Now>{c.to}</Now>
        </>
      );
    case 'special':
      if (!c.from) return <>Agent Special Notes added: <Now>{c.to}</Now></>;
      if (!c.to) return <>Agent Special Notes removed: <Was>{c.from}</Was></>;
      return (
        <>
          Agent Special Notes changed from <Was>{c.from}</Was> to <Now>{c.to}</Now>
        </>
      );
    case 'reply-edited':
      return (
        <>
          Saved reply edited, from <Was>{c.from}</Was> to <Now>{c.to}</Now>
        </>
      );
    case 'reply-added':
      return <>Saved reply added: <Now>{c.v}</Now></>;
    case 'reply-removed':
      return <>Saved reply removed: <Was>{c.v}</Was></>;
    case 'media-added':
      return (
        <>
          {c.t === 'img' ? 'Image' : 'Video'} added{' '}
          {c.t === 'img' ? <img className="thumb" src={c.v} alt="" /> : null}
        </>
      );
    case 'media-removed':
      return (
        <>
          {c.t === 'img' ? 'Image' : 'Video'} removed{' '}
          {c.t === 'img' ? <img className="thumb" src={c.v} alt="" /> : null}
        </>
      );
    case 'reordered':
      return <>Saved replies were put in a different order</>;
    default:
      return null;
  }
}

// The full content of one version, exactly as it was.
function Snapshot({ v }) {
  return (
    <div className="snap">
      <div className="lbl">Title</div>
      <div>
        <b>{v.title}</b>
      </div>
      {v.special_notes ? (
        <>
          <div className="lbl">Agent Special Notes</div>
          <div className="alert">{v.special_notes}</div>
        </>
      ) : null}
      {(v.blocks || []).map((b, i) => (
        <div key={i}>
          <div className="lbl">{b.t === 'text' ? 'Saved Reply' : b.t === 'img' ? 'Image' : 'Video'}</div>
          {b.t === 'text' && <div className="reply">{b.v}</div>}
          {b.t === 'img' && <img className="thumb" src={b.v} alt="" />}
          {b.t === 'vid' && <video className="thumb" src={b.v} controls preload="metadata" />}
        </div>
      ))}
    </div>
  );
}

// Every saved version of a note, newest first, with Restore This Version.
export default function History({ noteId, title, canRestore, onRestored, onClose }) {
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(null);
  const [armed, setArmed] = useState(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('note_versions')
      .select('*')
      .eq('note_id', noteId)
      .order('version', { ascending: false });
    if (error) {
      notify('Could not load the history.', 'err');
      setRows([]);
      return;
    }
    setRows(data);
  }, [noteId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (armed === null) return;
    const t = setTimeout(() => setArmed(null), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  async function restore(r) {
    const { data, error } = await supabase.rpc('restore_note_version', {
      p_note: noteId,
      p_version: r.version,
    });
    setArmed(null);
    if (error) {
      notify('Could not restore that version.', 'err');
      return;
    }
    notify(`Version ${r.version} restored`);
    onRestored(data);
    load();
  }

  return (
    <>
      <div className="fh">
        <strong>Version History</strong>
        <div className="meta">{title}</div>
      </div>
      <div className="fb">
        {rows === null && <div className="meta">Loading…</div>}
        {rows && !rows.length && (
          <div className="meta">No history yet. Changes made from now on will appear here.</div>
        )}
        {rows &&
          rows.map((r, i) => {
            const prev = rows[i + 1];
            const changes = prev && r.action !== 'deleted' ? describeChanges(prev, r) : [];
            const restorable = canRestore && i !== 0 && r.action !== 'deleted';
            return (
              <div className="vr" key={r.id}>
                <div className="vh">
                  <div>
                    <div className="vt">
                      <b>Version {r.version}</b>
                      <span className="tag">{label(r)}</span>
                      {i === 0 && r.action !== 'deleted' && <span className="tag now">Current</span>}
                    </div>
                    <div className="meta">
                      {r.changed_by_name || 'Unknown'} on {fmt(r.changed_at)}
                    </div>
                  </div>
                  <div className="bt">
                    <button className="sm" onClick={() => setOpen(open === r.version ? null : r.version)}>
                      {open === r.version ? 'Hide Version' : 'View Version'}
                    </button>
                    {restorable && (
                      <button
                        className="sm pri"
                        onClick={() => (armed === r.version ? restore(r) : setArmed(r.version))}
                      >
                        {armed === r.version ? 'Confirm Restore' : 'Restore This Version'}
                      </button>
                    )}
                  </div>
                </div>
                {changes.length > 0 ? (
                  <ul className="chg">
                    {changes.map((c, j) => (
                      <li key={j}>
                        <Change c={c} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="meta">
                    {r.action === 'deleted'
                      ? 'This note was deleted. This is how it looked.'
                      : r.action === 'created' || r.action === 'baseline'
                      ? summary(r)
                      : 'No visible changes.'}
                  </div>
                )}
                {open === r.version && <Snapshot v={r} />}
              </div>
            );
          })}
      </div>
      <div className="ff">
        <span className="meta">
          {canRestore ? 'Restoring keeps the current content as a version, so you can undo it.' : ''}
        </span>
        <button className="pri" onClick={onClose}>
          Done
        </button>
      </div>
    </>
  );
}
