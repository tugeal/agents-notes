'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { hap, notify } from '../lib/feedback';
import { copyText, copyImage, saveFile, slug, extOf } from '../lib/media';
import Act from './Act';
import Modal from './Modal';
import Editor from './Editor';
import Users, { ROLE } from './Users';
import History from './History';
import Logs from './Logs';

const TN = { text: 'Saved Reply', img: 'Image', vid: 'Video' };
const byName = (a, b) => a.name.localeCompare(b.name);
const txt = (n) => (n.blocks || []).filter((b) => b.t === 'text').map((b) => b.v).join(' ');
const fmt = (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const initials = (s) =>
  (s || '?').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const tone = (id) => [...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 6;

// One saved reply: a text, an image or a video, each with its own buttons.
function Block({ b, i, title, onZoom }) {
  const file = `${slug(title)}-${b.t === 'img' ? 'image' : 'video'}-${i + 1}.${b.t === 'text' ? 'txt' : extOf(b.v)}`;
  return (
    <section>
      <div className="row">
        <span className="lbl">{TN[b.t]}</span>
        <span className="bt">
          {b.t === 'text' && (
            <Act
              label="Copy Reply"
              done="Copied"
              run={() => copyText(b.v)}
              okMsg="Copied to clipboard"
              badMsg="Couldn’t copy. Try again."
            />
          )}
          {b.t === 'img' && (
            <>
              <Act
                label="Copy Image"
                done="Copied"
                run={() => copyImage(b.v)}
                okMsg="Image copied"
                badMsg="Couldn’t copy the image. Use Save Image instead."
              />
              <Act
                label="Save Image"
                done="Saved"
                run={() => saveFile(b.v, file)}
                okMsg="Saved to your device"
                badMsg="Couldn’t save this file."
              />
            </>
          )}
          {b.t === 'vid' && (
            <>
              <Act
                label="Copy Video Link"
                done="Copied"
                run={() => copyText(b.v)}
                okMsg="Video link copied"
                badMsg="Couldn’t copy. Try again."
              />
              <Act
                label="Save Video"
                done="Saved"
                run={() => saveFile(b.v, file)}
                okMsg="Saved to your device"
                badMsg="Couldn’t save this file."
              />
            </>
          )}
        </span>
      </div>
      {b.t === 'text' && <div className="reply">{b.v}</div>}
      {b.t === 'img' && <img src={b.v} alt={title} onClick={() => onZoom(b.v)} />}
      {b.t === 'vid' && <video src={b.v} controls preload="metadata" />}
    </section>
  );
}

export default function Workspace({ me, onSignOut }) {
  const can = me.role === 'admin' || me.role === 'editor';
  const [clients, setClients] = useState([]);
  const [notes, setNotes] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [cur, setCur] = useState(null);
  const [sel, setSel] = useState(null);
  const [q, setQ] = useState('');
  const [cq, setCq] = useState('');
  const [side, setSide] = useState(false);
  const [detail, setDetail] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [draft, setDraft] = useState('');
  const [editor, setEditor] = useState(null);
  const [delClient, setDelClient] = useState(false);
  const [usersOpen, setUsersOpen] = useState(false);
  const [armed, setArmed] = useState(false);
  const [zoom, setZoom] = useState(null);
  const [history, setHistory] = useState(null); // { noteId, title }
  const [logsOpen, setLogsOpen] = useState(false);
  const detRef = useRef(null);
  const cancelRename = useRef(false);

  // ---- data ----
  const load = useCallback(async () => {
    const [c, n] = await Promise.all([
      supabase.from('clients').select('*').order('name'),
      supabase.from('notes').select('*').order('updated_at', { ascending: false }),
    ]);
    if (c.error || n.error) {
      notify('Could not load your notes. Check your connection.', 'err');
      return;
    }
    setClients(c.data);
    setNotes(n.data);
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Keep everyone in sync when someone else changes something.
  useEffect(() => {
    let t;
    const ch = supabase
      .channel('agent-notes')
      .on('postgres_changes', { event: '*', schema: 'public' }, () => {
        clearTimeout(t);
        t = setTimeout(load, 400);
      })
      .subscribe();
    return () => {
      clearTimeout(t);
      supabase.removeChannel(ch);
    };
  }, [load]);

  // Light tap on every button press.
  useEffect(() => {
    const f = (e) => {
      if (e.target.closest && e.target.closest('button,.it,.cl')) hap('tap');
    };
    document.addEventListener('click', f, true);
    return () => document.removeEventListener('click', f, true);
  }, []);

  useEffect(() => {
    if (clients.length && !clients.some((c) => c.id === cur)) setCur(clients[0].id);
  }, [clients, cur]);

  // ---- what is on screen ----
  const client = clients.find((c) => c.id === cur) || null;
  const k = q.toLowerCase();
  const list = notes.filter(
    (n) =>
      n.client_id === cur &&
      (!k || `${n.title} ${txt(n)} ${n.special_notes || ''}`.toLowerCase().includes(k))
  );
  const note = list.find((n) => n.id === sel) || list[0] || null;
  const shownClients = clients.filter((c) => c.name.toLowerCase().includes(cq.toLowerCase()));
  const countOf = (id) => notes.filter((n) => n.client_id === id).length;

  useEffect(() => {
    setDraft(client ? client.name : '');
  }, [client?.name]);

  useEffect(() => {
    setArmed(false);
  }, [note?.id]);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  // ---- actions ----
  function pick(id) {
    setCur(id);
    setQ('');
    setCq('');
    setSel(null);
    setDetail(false);
    setSide(false);
  }

  function openNote(id) {
    setSel(id);
    setDetail(true);
    if (detRef.current) detRef.current.scrollTop = 0;
  }

  async function addClient() {
    const name = newName.trim();
    if (!name) {
      notify('Enter a client name.', 'err');
      return;
    }
    const { data, error } = await supabase.from('clients').insert({ name }).select().single();
    if (error) {
      notify('Could not add the client.', 'err');
      return;
    }
    setClients((cs) => [...cs, data].sort(byName));
    setNewName('');
    setAdding(false);
    pick(data.id);
    notify('Client added');
  }

  async function commitName() {
    if (!can || !client) return;
    if (cancelRename.current) {
      cancelRename.current = false;
      setDraft(client.name);
      return;
    }
    const v = draft.trim();
    if (v === client.name) return;
    if (!v) {
      setDraft(client.name);
      notify('Enter a client name.', 'err');
      return;
    }
    const { error } = await supabase.from('clients').update({ name: v }).eq('id', client.id);
    if (error) {
      setDraft(client.name);
      notify('Could not rename the client.', 'err');
      return;
    }
    setClients((cs) => cs.map((c) => (c.id === client.id ? { ...c, name: v } : c)).sort(byName));
    notify('Client renamed');
  }

  async function doDeleteClient() {
    const { error } = await supabase.from('clients').delete().eq('id', cur);
    if (error) {
      notify('Could not delete the client.', 'err');
      return;
    }
    setDelClient(false);
    setClients((cs) => cs.filter((c) => c.id !== cur));
    setNotes((ns) => ns.filter((n) => n.client_id !== cur));
    setCur(null);
    notify('Client deleted');
  }

  async function saveNote(vals, existing) {
    const res = existing
      ? await supabase.from('notes').update(vals).eq('id', existing.id).select().single()
      : await supabase.from('notes').insert({ ...vals, client_id: cur }).select().single();
    if (res.error) {
      notify('Could not save the note.', 'err');
      return false;
    }
    setNotes((ns) => [res.data, ...ns.filter((n) => n.id !== res.data.id)]);
    setSel(res.data.id);
    setQ('');
    notify(existing ? 'Note updated' : 'Note created');
    return true;
  }

  async function doDeleteNote() {
    const { error } = await supabase.from('notes').delete().eq('id', note.id);
    if (error) {
      notify('Could not delete the note.', 'err');
      return;
    }
    setNotes((ns) => ns.filter((n) => n.id !== note.id));
    setArmed(false);
    setDetail(false);
    notify('Note deleted');
  }

  // ---- screen ----
  return (
    <div className={`app${detail ? ' d' : ''}`}>
      <aside className={side ? 'open' : ''}>
        <div className="brand">
          <span className="logo">A</span>Agent Notes
        </div>
        <input
          className="in srch"
          type="search"
          placeholder="Search clients"
          aria-label="Search clients"
          value={cq}
          onChange={(e) => setCq(e.target.value)}
        />
        <nav className="clients">
          {shownClients.map((c) => (
            <button key={c.id} className={`cl${c.id === cur ? ' on' : ''}`} onClick={() => pick(c.id)}>
              <i className={`ca c${tone(c.id)}`}>{c.name[0]}</i>
              <em>{c.name}</em>
              <span>{countOf(c.id)}</span>
            </button>
          ))}
          {!shownClients.length && (
            <div className="meta" style={{ padding: '8px 10px' }}>
              {loaded ? 'No clients found.' : 'Loading…'}
            </div>
          )}
        </nav>
        {can &&
          (adding ? (
            <div className="add">
              <input
                className="in"
                autoFocus
                placeholder="Client name"
                aria-label="Client name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addClient();
                  if (e.key === 'Escape') {
                    setAdding(false);
                    setNewName('');
                  }
                }}
                onBlur={(e) => {
                  if (!e.target.value.trim()) setTimeout(() => setAdding(false), 150);
                }}
              />
              <button className="pri" onClick={addClient}>
                Add
              </button>
            </div>
          ) : (
            <button className="ghost" onClick={() => setAdding(true)}>
              + New Client
            </button>
          ))}
        <div className="me">
          <span className="av">{initials(me.full_name || me.email)}</span>
          <div>
            <div className="who">{me.full_name || me.email}</div>
            <div className="meta">{ROLE[me.role]}</div>
          </div>
        </div>
        <div className="acts2">
          {me.role === 'admin' && (
            <>
              <button onClick={() => setUsersOpen(true)}>Manage Users</button>
              <button onClick={() => setLogsOpen(true)}>Logs</button>
            </>
          )}
          <button className="wide" onClick={onSignOut}>
            Sign Out
          </button>
        </div>
      </aside>
      <div className="scrim" onClick={() => setSide(false)} />

      <section className="listp">
        <div className="lh">
          <div className="lt">
            <button className="menu" onClick={() => setSide(true)}>
              Clients
            </button>
            <h1>
              <input
                className="h1in"
                value={draft}
                readOnly={!can}
                title={can ? 'Click to rename' : ''}
                aria-label={can ? 'Client name. Click to rename' : 'Client name'}
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => setDraft(e.target.value)}
                onFocus={(e) => {
                  const t = e.target;
                  setTimeout(() => t.select(), 0);
                }}
                onBlur={commitName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                  if (e.key === 'Escape') {
                    cancelRename.current = true;
                    e.currentTarget.blur();
                  }
                }}
              />
            </h1>
            {can && client && (
              <button className="pri" onClick={() => setEditor({ note: null })}>
                New Note
              </button>
            )}
          </div>
          <input
            className="in srch"
            type="search"
            placeholder="Search notes by title or keyword"
            aria-label="Search notes"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="items">
          {list.map((n) => (
            <button
              key={n.id}
              className={`it${note && n.id === note.id ? ' on' : ''}`}
              onClick={() => openNote(n.id)}
            >
              <b>{n.title}</b>
              <span>{txt(n)}</span>
            </button>
          ))}
          {!list.length && (
            <div className="empty">
              <b>{!loaded ? 'Loading' : !client ? 'No clients yet' : q ? 'No notes found' : 'No notes yet'}</b>
              {!loaded
                ? 'Getting your notes.'
                : !client
                ? can
                  ? 'Select + New Client in the sidebar to add the first one.'
                  : 'Ask an admin to add a client.'
                : q
                ? 'Try a different word.'
                : can
                ? 'Select New Note to add the first one.'
                : 'Nothing has been added for this client yet.'}
            </div>
          )}
        </div>
        <div className="lf">
          <span className="meta">
            {list.length} note{list.length === 1 ? '' : 's'}
            {q ? ' found' : ''}
          </span>
          {can && client && (
            <button className="dng" onClick={() => setDelClient(true)}>
              Delete Client
            </button>
          )}
        </div>
      </section>

      <main className="detp" ref={detRef}>
        <div className="det">
          {note ? (
            <>
              <div className="hd">
                <button className="back" onClick={() => setDetail(false)}>
                  Back to Notes
                </button>
                <div className="dh">
                  <div>
                    <h2>{note.title}</h2>
                    <div className="meta mrow">
                      <span>
                        Last Updated By {note.updated_by_name || 'Unknown'} on {fmt(note.updated_at)}
                      </span>
                      {can && (
                        <button
                          className="sm"
                          onClick={() => setHistory({ noteId: note.id, title: note.title })}
                        >
                          Version History
                        </button>
                      )}
                    </div>
                  </div>
                  {can && (
                    <span className="acts">
                      <button onClick={() => setEditor({ note })}>Edit</button>
                      <button
                        className="dng"
                        data-s={armed ? '1' : undefined}
                        onClick={() => (armed ? doDeleteNote() : setArmed(true))}
                      >
                        {armed ? 'Confirm Delete' : 'Delete'}
                      </button>
                    </span>
                  )}
                </div>
                {note.special_notes && (
                  <div className="alert">
                    <b>Agent Special Notes</b>
                    {note.special_notes}
                  </div>
                )}
              </div>
              <div className="send">
                {(note.blocks || []).map((b, i) => (
                  <Block key={i} b={b} i={i} title={note.title} onZoom={setZoom} />
                ))}
                {!(note.blocks || []).length && <div className="meta">No saved reply yet.</div>}
              </div>
            </>
          ) : (
            <div className="empty">
              <b>No note to show</b>Select a note and it will appear here.
            </div>
          )}
        </div>
      </main>

      <Modal open={!!editor} onClose={() => setEditor(null)}>
        {editor && client && (
          <Editor
            key={editor.note ? editor.note.id : 'new'}
            note={editor.note}
            client={client}
            me={me}
            onSave={saveNote}
            onClose={() => setEditor(null)}
          />
        )}
      </Modal>

      <Modal id="cd" open={delClient} onClose={() => setDelClient(false)}>
        <div className="fh">
          <strong>Delete Client</strong>
        </div>
        <div className="fb">
          <div>
            {client
              ? `${client.name} will be deleted along with ${countOf(client.id)} note${
                  countOf(client.id) === 1 ? '' : 's'
                }. This can’t be undone.`
              : ''}
          </div>
        </div>
        <div className="ff">
          <span className="meta" />
          <button onClick={() => setDelClient(false)}>Cancel</button>
          <button className="pri bad" onClick={doDeleteClient}>
            Delete Client
          </button>
        </div>
      </Modal>

      <Modal id="ud" open={usersOpen} onClose={() => setUsersOpen(false)}>
        {usersOpen && <Users me={me} onClose={() => setUsersOpen(false)} />}
      </Modal>

      <Modal id="lg2" open={logsOpen} onClose={() => setLogsOpen(false)}>
        {logsOpen && <Logs onOpenNote={(n) => setHistory(n)} onClose={() => setLogsOpen(false)} />}
      </Modal>

      <Modal id="hd2" open={!!history} onClose={() => setHistory(null)}>
        {history && (
          <History
            key={history.noteId}
            noteId={history.noteId}
            title={history.title}
            canRestore={can && notes.some((n) => n.id === history.noteId)}
            onRestored={(row) => setNotes((ns) => [row, ...ns.filter((n) => n.id !== row.id)])}
            onClose={() => setHistory(null)}
          />
        )}
      </Modal>

      <Modal id="view" open={!!zoom} onClose={() => setZoom(null)}>
        {zoom && <img src={zoom} alt="Enlarged" onClick={() => setZoom(null)} />}
      </Modal>
    </div>
  );
}
