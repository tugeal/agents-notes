'use client';

import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { notify } from '../lib/feedback';

export default function Login() {
  const [mode, setMode] = useState('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const res =
      mode === 'in'
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: { data: { full_name: name.trim() } },
          });
    setBusy(false);
    if (res.error) {
      setMsg(res.error.message);
      notify(res.error.message, 'err');
      return;
    }
    if (mode === 'up' && !res.data.session) {
      setMsg('Account created. Check your email to confirm it, then sign in.');
    }
  }

  return (
    <div className="lg">
      <form className="lgc" onSubmit={submit}>
        <div className="brand">
          <span className="logo">A</span>Agent Notes
        </div>
        <h1 className="lgt">{mode === 'in' ? 'Sign In' : 'Create Account'}</h1>
        {mode === 'up' && (
          <label className="fl">
            Your Name
            <input
              className="in"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              required
            />
          </label>
        )}
        <label className="fl">
          Email
          <input
            className="in"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label className="fl">
          Password
          <input
            className="in"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            minLength={6}
            required
          />
        </label>
        {msg && <div className="meta">{msg}</div>}
        <button className="pri" disabled={busy}>
          {busy ? 'Please wait' : mode === 'in' ? 'Sign In' : 'Create Account'}
        </button>
        <button
          type="button"
          className="lnk"
          onClick={() => {
            setMode(mode === 'in' ? 'up' : 'in');
            setMsg('');
          }}
        >
          {mode === 'in' ? 'Need an account? Create one' : 'Already have an account? Sign in'}
        </button>
        {mode === 'up' && (
          <div className="meta">
            New accounts need approval from an admin before they can see any notes. The first
            account ever created becomes the admin.
          </div>
        )}
      </form>
    </div>
  );
}
