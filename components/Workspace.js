'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, PROOF_BUCKET } from '../lib/supabase';
import { hap, notify } from '../lib/feedback';
import { copyText, copyImage, saveFile, slug, extOf } from '../lib/media';
import Act from './Act';
import Modal from './Modal';
import Editor from './Editor';
import Users, { ROLE } from './Users';
import History from './History';
import Logs from './Logs';
import ProofAdd from './ProofAdd';
import { imagesFrom, signProofs, uploadProof } from '../lib/proof';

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
  const isAdmin = me.role === 'admin';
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
  const [proofs, setProofs] = useState([]);
  const [proofOk, setProofOk] = useState(true); // false until the database update has been run
  const [proofUrls, setProofUrls] = useState({});
  const [pending, setPending] = useState(null); // { files, noteId, title }
  const [armedProof, setArmedProof] = useState(null);
  const [dropping, setDropping] = useState(false);
  const proofInput = useRef(null);
  const ctx = useRef({});
  const detRef = useRef(null);
  const cancelRename = useRef(false);

  // ---- data ----
  const load = useCallback(async () => {
    const [c, n, p] = await Promise.all([
      supabase.from('clients').select('*').order('name'),
      supabase.from('notes').select('*').order('updated_at', { ascending: false }),
      supabase.from('note_proofs').select('*').order('created_at'),
    ]);
    if (c.error || n.error) {
      notify('Could not load your notes. Check your connection.', 'err');
      return;
    }
    setClients(c.data);
    setNotes(n.data);
    if (p.error) {
      setProofOk(false); // the Proof update has not been installed yet
    } else {
      setProofOk(true);
      setProofs(p.data);
    }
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
  const proofCount = (id) => proofs.filter((p) => p.note_id === id).length;
  const noteProofs = note ? proofs.filter((p) => p.note_id === note.id) : [];
  const proofKey = noteProofs.map((p) => p.path).join('|');

  // Proof pictures are private, so each one needs a temporary link before it can be shown.
  useEffect(() => {
    const need = noteProofs.map((p) => p.path).filter((p) => !proofUrls[p]);
    if (!need.length) return;
    let live = true;
    signProofs(need).then((m) => {
      if (live) setProofUrls((u) => ({ ...u, ...m }));
    });
    return () => {
      live = false;
    };
  }, [proofKey]);

  useEffect(() => {
    if (armedProof === null) return;
    const t = setTimeout(() => setArmedProof(null), 3000);
    return () => clearTimeout(t);
  }, [armedProof]);

  // Admin: pressing Ctrl+V on a note (outside any text box) offers to save the pasted screenshot as proof.
  ctx.current = {
    isAdmin,
    noteId: note ? note.id : null,
    title: note ? note.title : '',
    blocked: !!(editor || delClient || usersOpen || logsOpen || history || pending || zoom),
  };
  useEffect(() => {
    const f = (e) => {
      const c = ctx.current;
      if (!c.isAdmin || !c.noteId || c.blocked) return;
      const t = document.activeElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const files = imagesFrom(e.clipboardData);
      if (!files.length) return;
      e.preventDefault();
      setPending({ files, noteId: c.noteId, title: c.title });
    };
    document.addEventListener('paste', f);
    return () => document.removeEventListener('paste', f);
  }, []);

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
    dropProofs(notes.filter((n) => n.client_id === cur).map((n) => n.id));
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
    dropProofs([note.id]);
    setNotes((ns) => ns.filter((n) => n.id !== note.id));
    setArmed(false);
    setDetail(false);
    notify('Note deleted');
  }

  async function addProof(files, noteId) {
    const added = [];
    for (const f of files) {
      if (f.size > 10e6) {
        notify('A screenshot is too large (max 10 MB).', 'err');
        continue;
      }
      let path;
      try {
        path = await uploadProof(f, noteId);
      } catch (e) {
        notify('Could not upload the screenshot.', 'err');
        continue;
      }
      const ins = await supabase.from('note_proofs').insert({ note_id: noteId, path }).select().single();
      if (ins.error) {
        supabase.storage.from(PROOF_BUCKET).remove([path]);
        notify('Could not save the proof.', 'err');
        continue;
      }
      added.push(ins.data);
    }
    if (added.length) {
      setProofs((ps) => [...ps, ...added]);
      notify(added.length === 1 ? 'Proof added' : `${added.length} proofs added`);
    }
    return added.length > 0;
  }

  async function removeProof(p) {
    const { error } = await supabase.from('note_proofs').delete().eq('id', p.id);
    setArmedProof(null);
    if (error) {
      notify('Could not remove the proof.', 'err');
      return;
    }
    supabase.storage.from(PROOF_BUCKET).remove([p.path]);
    setProofs((ps) => ps.filter((x) => x.id !== p.id));
    notify('Proof removed');
  }

  // Tidy up proof files when a note or client is deleted (only admins are allowed to delete the files).
  function dropProofs(ids) {
    const gone = proofs.filter((p) => ids.includes(p.note_id));
    if (!gone.length) return;
    supabase.storage.from(PROOF_BUCKET).remove(gone.map((p) => p.path));
    setProofs((ps) => ps.filter((p) => !ids.includes(p.note_id)));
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
              <div className="tl">
                <b>{n.title}</b>
                {proofCount(n.id) > 0 && <i className="tag ok">Confirmed</i>}
              </div>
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
                      {proofCount(note.id) > 0 && <span className="tag ok">Confirmed by Client</span>}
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
              {proofOk && (
                <div className="proof">
                  <div className="row">
                    <span className="lbl">Proof</span>
                    {isAdmin && (
                      <button onClick={() => proofInput.current && proofInput.current.click()}>
                        Add Screenshot
                      </button>
                    )}
                  </div>
                  <div className="meta">Screenshots of the client confirming this note.</div>
                  {isAdmin && (
                    <div
                      className={`pz${dropping ? ' on' : ''}`}
                      tabIndex={0}
                      onPaste={(e) => {
                        const f = imagesFrom(e.clipboardData);
                        if (!f.length) return;
                        e.preventDefault();
                        e.stopPropagation();
                        setPending({ files: f, noteId: note.id, title: note.title });
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDropping(true);
                      }}
                      onDragLeave={() => setDropping(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDropping(false);
                        const f = imagesFrom(e.dataTransfer);
                        if (f.length) setPending({ files: f, noteId: note.id, title: note.title });
                      }}
                    >
                      Click here, then press Ctrl+V to paste a screenshot. You can also drop an image here.
                    </div>
                  )}
                  <input
                    ref={proofInput}
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={(e) => {
                      const f = [...e.target.files];
                      e.target.value = '';
                      if (f.length) setPending({ files: f, noteId: note.id, title: note.title });
                    }}
                  />
                  {noteProofs.length ? (
                    <div className="pgrid">
                      {noteProofs.map((p) => (
                        <figure className="pi" key={p.id}>
                          {proofUrls[p.path] ? (
                            <img
                              src={proofUrls[p.path]}
                              alt="Client confirmation screenshot"
                              onClick={() => setZoom(proofUrls[p.path])}
                            />
                          ) : (
                            <div className="pload">Loading…</div>
                          )}
                          <figcaption className="meta">
                            Added by {p.added_by_name || 'Unknown'} on {fmt(p.created_at)}
                          </figcaption>
                          {isAdmin && (
                            <button
                              className="sm dng"
                              data-s={armedProof === p.id ? '1' : undefined}
                              onClick={() => (armedProof === p.id ? removeProof(p) : setArmedProof(p.id))}
                            >
                              {armedProof === p.id ? 'Confirm Remove' : 'Remove'}
                            </button>
                          )}
                        </figure>
                      ))}
                    </div>
                  ) : (
                    <div className="meta">No proof has been added yet.</div>
                  )}
                </div>
              )}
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

      <Modal id="pf" open={!!pending} onClose={() => setPending(null)}>
        {pending && (
          <ProofAdd
            files={pending.files}
            title={pending.title}
            onConfirm={(files) => addProof(files, pending.noteId)}
            onClose={() => setPending(null)}
          />
        )}
      </Modal>

      <Modal id="view" open={!!zoom} onClose={() => setZoom(null)}>
        {zoom && <img src={zoom} alt="Enlarged" onClick={() => setZoom(null)} />}
      </Modal>
    </div>
  );
}
