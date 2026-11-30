'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { onToast } from '../lib/feedback';

// Small success and error messages. They appear inside an open dialog when there is one.
export default function Toasts() {
  const [list, setList] = useState([]);

  useEffect(
    () =>
      onToast((t) => {
        setList((l) => [...l.slice(-2), t]);
        setTimeout(
          () => setList((l) => l.filter((x) => x.id !== t.id)),
          t.type === 'ok' ? 2400 : 4000
        );
      }),
    []
  );

  if (!list.length || typeof document === 'undefined') return null;
  const open = document.querySelectorAll('dialog[open]');
  const host = open.length ? open[open.length - 1] : document.body;
  return createPortal(
    <div id="toasts" role="status">
      {list.map((t) => (
        <div key={t.id} className={`toast ${t.type}`}>
          <i />
          <span>{t.msg}</span>
        </div>
      ))}
    </div>,
    host
  );
}
