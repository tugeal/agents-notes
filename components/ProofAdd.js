'use client';

import { useEffect, useMemo, useState } from 'react';

// Shows the pasted screenshots and asks for a final OK before they are saved as proof.
export default function ProofAdd({ files, title, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);

  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  async function go() {
    setBusy(true);
    const ok = await onConfirm(files);
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <>
      <div className="fh">
        <strong>Add Proof</strong>
        <div className="meta">{title}</div>
      </div>
      <div className="fb">
        <div className="meta">
          Check that this shows the client confirming the note. Every agent will see it on the note.
        </div>
        <div className="pgrid">
          {urls.map((u, i) => (
            <img key={i} className="pimg" src={u} alt="Screenshot preview" />
          ))}
        </div>
      </div>
      <div className="ff">
        <span className="meta" />
        <button onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button className="pri" onClick={go} disabled={busy}>
          {busy ? 'Uploading' : 'Add Proof'}
        </button>
      </div>
    </>
  );
}
