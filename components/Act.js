'use client';

import { useState } from 'react';
import { notify } from '../lib/feedback';

// A button that runs an action, then shows success or failure on the button and as a message.
export default function Act({ label, done = 'Done', run, okMsg, badMsg, className = 'pri' }) {
  const [state, setState] = useState('');

  async function click() {
    const result = await run();
    setState(result ? 'ok' : 'bad');
    notify(result ? okMsg : badMsg, result ? 'ok' : 'err');
    setTimeout(() => setState(''), 1500);
  }

  return (
    <button className={`${className} ${state}`} onClick={click}>
      {state === 'ok' ? done : state === 'bad' ? 'Failed' : label}
    </button>
  );
}
