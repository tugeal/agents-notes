'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { notify } from '../lib/feedback';

export const ROLE = { admin: 'Admin', editor: 'Can Edit', viewer: 'View Only', none: 'No Access' };

// Admin only: choose who can edit, who can only view, and who has no access.
export default function Users({ me, onClose }) {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    supabase
      .from('profiles')
      .select('*')
      .order('created_at')
      .then(({ data, error }) => {
        if (error) notify('Could not load users.', 'err');
        else setRows(data);
      });
  }, []);

  async function setRole(u, role) {
    const { error } = await supabase.from('profiles').update({ role }).eq('id', u.id);
    if (error) {
      notify('Could not change that user.', 'err');
      return;
    }
    setRows((rs) => rs.map((r) => (r.id === u.id ? { ...r, role } : r)));
    notify(`${u.full_name || u.email} is now ${ROLE[role]}`);
  }

  return (
    <>
      <div className="fh">
        <strong>Manage Users</strong>
        <div className="meta">Choose who can edit and who can only view.</div>
      </div>
      <div className="fb">
        <div className="meta">
          Admin manages users and can do everything. Can Edit adds, changes and deletes clients and
          notes. View Only can read and copy. New sign-ups start with No Access until you approve
          them here.
        </div>
        <div className="ul">
          {rows === null ? (
            <div className="meta">Loading…</div>
          ) : (
            rows.map((u) => (
              <div className="ur" key={u.id}>
                <div>
                  <div className="who">
                    {u.full_name || u.email}
                    {u.id === me.id ? ' (you)' : ''}
                  </div>
                  <div className="meta">{u.role === 'none' ? `${u.email}. Needs approval` : u.email}</div>
                </div>
                <select
                  className="sel"
                  value={u.role}
                  disabled={u.id === me.id}
                  onChange={(e) => setRole(u, e.target.value)}
                  aria-label={`Access for ${u.full_name || u.email}`}
                >
                  {Object.keys(ROLE).map((r) => (
                    <option key={r} value={r}>
                      {ROLE[r]}
                    </option>
                  ))}
                </select>
              </div>
            ))
          )}
        </div>
      </div>
      <div className="ff">
        <span className="meta" />
        <button className="pri" onClick={onClose}>
          Done
        </button>
      </div>
    </>
  );
}
