'use client';

import { useRef, useState } from 'react';
import { notify } from '../lib/feedback';
import { uploadMedia, removeMedia } from '../lib/media';

const TN = { text: 'Saved Reply', img: 'Image', vid: 'Video' };
const fmt = (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

// The window for creating or editing a note. A note is a title, internal notes,
// and an ordered list of saved replies (text, image or video).
export default function Editor({ note, client, me, onSave, onClose }) {
  const [title, setTitle] = useState(note ? note.title : '');
  const [sp, setSp] = useState(note ? note.special_notes || '' : '');
  const [blocks, setBlocks] = useState(
    note ? (note.blocks || []).map((b) => ({ ...b })) : [{ t: 'text', v: '' }]
  );
  const [busy, setBusy] = useState(0);
  const [err, setErr] = useState('');
  const fresh = useRef([]); // files uploaded during this edit
  const fi = useRef(null);
  const fv = useRef(null);

  const move = (i, d) =>
    setBlocks((bs) => {
      const a = [...bs];
      [a[i], a[i + d]] = [a[i + d], a[i]];
      return a;
    });
  const setText = (i, v) => setBlocks((bs) => bs.map((b, j) => (j === i ? { ...b, v } : b)));
  const remove = (i) => setBlocks((bs) => bs.filter((_, j) => j !== i));

  async function addFiles(fileList, t) {
    const files = [...fileList];
    const max = t === 'img' ? 10e6 : 50e6;
    const big = files.filter((f) => f.size > max).length;
    if (big) notify(`${big} file${big > 1 ? 's are' : ' is'} too large (max ${max / 1e6} MB each).`, 'err');
    const ok = files.filter((f) => f.size <= max);
    if (!ok.length) return;
    setBusy((n) => n + 1);
    const added = [];
    for (const f of ok) {
      try {
        const r = await uploadMedia(f, client.id);
        fresh.current.push(r.path);
        added.push({ t, v: r.url, p: r.path });
      } catch (e) {
        notify(`Could not upload ${f.name}.`, 'err');
      }
    }
    setBusy((n) => n - 1);
    if (added.length) {
      setBlocks((bs) => [...bs, ...added]);
      notify(`${added.length} ${t === 'img' ? 'image' : 'video'}${added.length > 1 ? 's' : ''} added`);
    }
  }

  async function save() {
    const t = title.trim();
    if (!t) {
      setErr('Add a title before saving.');
      notify('Add a title before saving.', 'err');
      return;
    }
    const cleaned = blocks
      .map((b) => (b.t === 'text' ? { ...b, v: b.v.trim() } : b))
      .filter((b) => b.t !== 'text' || b.v);
    setBusy((n) => n + 1);
    const ok = await onSave({ title: t, special_notes: sp.trim(), blocks: cleaned }, note);
    setBusy((n) => n - 1);
    if (!ok) return;
    // Files uploaded in this session but removed again before saving are not used anywhere, so clean them up.
    // Files from earlier versions are kept, so Version History can still show them.
    const keep = new Set(cleaned.map((b) => b.p).filter(Boolean));
    removeMedia(fresh.current.filter((p) => !keep.has(p)));
    onClose();
  }

  function cancel() {
    if (fresh.current.length) removeMedia(fresh.current);
    onClose();
  }

  return (
    <>
      <div className="fh">
        <strong>{note ? 'Edit Note' : 'New Note'}</strong>
        <div className="meta">{client.name}</div>
      </div>
      <div className="fb">
        <label>
          Title
          <input
            className="in"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Example: Store hours"
          />
        </label>
        <label>
          Agent Special Notes{' '}
          <span className="hint">Internal only. Reminders or instructions about this reply</span>
          <textarea className="in" rows={3} value={sp} onChange={(e) => setSp(e.target.value)} />
        </label>
        <div>
          <div className="lb">
            Saved Replies{' '}
            <span className="hint">
              Add each message in the order you send it. Every text, image and video gets its own
              copy button.
            </span>
          </div>
          <div id="steps">
            {blocks.map((b, i) => (
              <div className="st" key={i}>
                <div className="sh">
                  <b>{TN[b.t]}</b>
                  <span>
                    <button className="lnk" disabled={i === 0} onClick={() => move(i, -1)}>
                      Up
                    </button>
                    <button className="lnk" disabled={i === blocks.length - 1} onClick={() => move(i, 1)}>
                      Down
                    </button>
                    <button className="lnk dng" onClick={() => remove(i)}>
                      Remove
                    </button>
                  </span>
                </div>
                {b.t === 'text' ? (
                  <textarea
                    className="in"
                    rows={3}
                    value={b.v}
                    onChange={(e) => setText(i, e.target.value)}
                  />
                ) : b.t === 'img' ? (
                  <img src={b.v} alt="" />
                ) : (
                  <video src={b.v} controls />
                )}
              </div>
            ))}
            {!blocks.length && <div className="meta">No saved replies yet. Add a text, image or video below.</div>}
          </div>
          <div className="add2">
            <button onClick={() => setBlocks((bs) => [...bs, { t: 'text', v: '' }])}>Add Text</button>
            <button onClick={() => fi.current.click()}>Add Images</button>
            <button onClick={() => fv.current.click()}>Add Videos</button>
          </div>
          <input
            ref={fi}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              addFiles(e.target.files, 'img');
              e.target.value = '';
            }}
          />
          <input
            ref={fv}
            type="file"
            accept="video/*"
            multiple
            hidden
            onChange={(e) => {
              addFiles(e.target.files, 'vid');
              e.target.value = '';
            }}
          />
        </div>
        <div className="meta">
          {note ? `Last Updated By ${note.updated_by_name || 'Unknown'} on ${fmt(note.updated_at)}. ` : ''}
          Saving records {me.full_name || me.email} as the latest editor.
        </div>
      </div>
      <div className="ff">
        <span className="meta">{err}</span>
        <button onClick={cancel}>Cancel</button>
        <button className="pri" disabled={busy > 0} onClick={save}>
          {busy > 0 ? 'Please wait' : 'Save Note'}
        </button>
      </div>
    </>
  );
}
