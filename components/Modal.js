'use client';

import { useEffect, useRef } from 'react';

// A dialog that opens as a centered window. Content is only rendered while it is open.
export default function Modal({ open, onClose, id, children }) {
  const ref = useRef(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} id={id} onClose={onClose}>
      {open ? children : null}
    </dialog>
  );
}
