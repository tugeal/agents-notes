'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase, configured } from '../lib/supabase';
import Login from './Login';
import Workspace from './Workspace';
import Toasts from './Toasts';

function Setup() {
  return (
    <div className="lg">
      <div className="lgc">
        <h1 className="lgt">Setup Needed</h1>
        <div className="meta">
          Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in Vercel
          (Settings, Environment Variables), then redeploy. The README has the steps.
        </div>
      </div>
    </div>
  );
}

function Pending({ me, onRefresh, onSignOut }) {
  return (
    <div className="lg">
      <div className="lgc">
        <div className="brand">
          <span className="logo">A</span>Agent Notes
        </div>
        <h1 className="lgt">Waiting for Approval</h1>
        <div className="meta">
          {me.full_name || me.email}, your account is ready. An admin needs to give you access
          before you can see any notes.
        </div>
        <div className="row2">
          <button onClick={onRefresh}>Check Again</button>
          <button onClick={onSignOut}>Sign Out</button>
        </div>
      </div>
    </div>
  );
}

export default function Shell() {
  const [session, setSession] = useState(undefined); // undefined = still checking
  const [me, setMe] = useState(undefined);

  const loadMe = useCallback(async (s) => {
    if (!s) {
      setMe(null);
      return;
    }
    const { data } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
    setMe(data || { id: s.user.id, email: s.user.email, full_name: '', role: 'none' });
  }, []);

  useEffect(() => {
    if (!configured) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      loadMe(data.session);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setTimeout(() => loadMe(s), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [loadMe]);

  async function signOut() {
    await supabase.auth.signOut();
    setMe(null);
  }

  let body;
  if (!configured) body = <Setup />;
  else if (session === undefined) body = <div className="lg"><div className="meta">Loading…</div></div>;
  else if (!session) body = <Login />;
  else if (!me) body = <div className="lg"><div className="meta">Loading…</div></div>;
  else if (me.role === 'none') body = <Pending me={me} onRefresh={() => loadMe(session)} onSignOut={signOut} />;
  else body = <Workspace me={me} onSignOut={signOut} />;

  return (
    <>
      {body}
      <Toasts />
    </>
  );
}
