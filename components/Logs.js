'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { notify } from '../lib/feedback';

const PAGE = 300;
const fmt = (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

const VERB = {
  note: {
    added: 'added the note',
    edited: 'edited the note',
    restored: 'restored a version of the note',
    deleted: 'deleted the note',
    'proof added': 'added proof to the note',
    'proof removed': 'removed proof from the note',
  },
  client: { added: 'added the client', renamed: 'renamed the client', deleted: 'deleted the client' },
  user: { 'access changed': 'changed access for', 'signed up': 'signed up' },
};

const ACTIONS = [
  ['added', 'Added'],
  ['edited', 'Edited'],
  ['restored', 'Restored'],
  ['deleted', 'Deleted'],
  ['proof added', 'Proof Added'],
  ['proof removed', 'Proof Removed'],
  ['renamed', 'Renamed'],
  ['access changed', 'Access Changed'],
  ['signed up', 'Signed Up'],
];

// Admin only: a record of who added, edited, restored and deleted things.
export default function Logs({ onOpenNote, onClose }) {
  const [rows, setRows] = useState(null);
  const [end, setEnd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [who, setWho] = useState('');
  const [act, setAct] = useState('');

  const load = useCallback(async (from, prior) => {
    setBusy(true);
    const { data, error } = await supabase
      .from('activity_log')
      .select('*')
      .order('at', { ascending: false })
      .range(from, from + PAGE - 1);
    setBusy(false);
    if (error) {
      notify('Could not load the logs.', 'err');
      if (!prior) setRows([]);
      return;
    }
    setRows([...(prior || []), ...data]);
    setEnd(data.length < PAGE);
  }, []);

  useEffect(() => {
    load(0, null);
  }, [load]);

  const people = [...new Set((rows || []).map((r) => r.user_name).filter(Boolean))].sort();
  const k = q.toLowerCase();
  const shown = (rows || []).filter(
    (r) =>
      (!who || r.user_name === who) &&
      (!act || r.action === act) &&
      (!k ||
        `${r.user_name || ''} ${r.title || ''} ${r.client_name || ''} ${r.detail || ''}`
          .toLowerCase()
          .includes(k))
  );

  return (
    <>
      <div className="fh">
        <strong>Logs</strong>
        <div className="meta">A record of who added, edited, restored and deleted things. Only admins can see this.</div>
      </div>
      <div className="fb">
        <div className="lfil">
          <input
            className="in srch"
            type="search"
            placeholder="Search the logs"
            aria-label="Search the logs"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select className="sel" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Filter by person">
            <option value="">All People</option>
            {people.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select className="sel" value={act} onChange={(e) => setAct(e.target.value)} aria-label="Filter by action">
            <option value="">All Actions</option>
            {ACTIONS.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div>
          {rows === null && <div className="meta">Loading…</div>}
          {rows && !shown.length && (
            <div className="meta">{rows.length ? 'No entries match.' : 'Nothing has been logged yet.'}</div>
          )}
          {shown.map((r) => (
            <div className="lr" key={r.id}>
              <div className="lm">
                <div>
                  <b>{r.user_name || 'Someone'}</b> {(VERB[r.entity] || {})[r.action] || r.action}
                  {r.action === 'signed up' ? '' : ` “${r.title}”`}
                  {r.client_name ? <span className="meta"> in {r.client_name}</span> : null}
                </div>
                {r.detail ? <div className="meta">{r.detail}</div> : null}
                <div className="meta">{fmt(r.at)}</div>
              </div>
              {r.entity === 'note' && (
                <button className="sm" onClick={() => onOpenNote({ noteId: r.entity_id, title: r.title })}>
                  View History
                </button>
              )}
            </div>
          ))}
        </div>
        {rows && !end && (
          <button onClick={() => load(rows.length, rows)} disabled={busy}>
            {busy ? 'Loading…' : 'Load Older Entries'}
          </button>
        )}
      </div>
      <div className="ff">
        <span className="meta">{rows ? `Showing ${shown.length} of ${rows.length} loaded entries.` : ''}</span>
        <button className="pri" onClick={onClose}>
          Done
        </button>
      </div>
    </>
  );
}
