import { supabase, PROOF_BUCKET } from './supabase';

// Image files from a paste or a drag-and-drop.
export function imagesFrom(data) {
  if (!data) return [];
  const fromItems = [...(data.items || [])]
    .filter((i) => i.kind === 'file' && i.type.startsWith('image/'))
    .map((i) => i.getAsFile())
    .filter(Boolean);
  if (fromItems.length) return fromItems;
  return [...(data.files || [])].filter((f) => f.type.startsWith('image/'));
}

// Proof files are private, so each one needs a temporary link to be shown.
// Returns an object like { "<path>": "<temporary link>" }.
export async function signProofs(paths) {
  if (!paths.length) return {};
  const { data, error } = await supabase.storage
    .from(PROOF_BUCKET)
    .createSignedUrls(paths, 60 * 60 * 6);
  if (error || !data) return {};
  const out = {};
  data.forEach((d) => {
    if (d.signedUrl) out[d.path] = d.signedUrl;
  });
  return out;
}

export async function uploadProof(file, noteId) {
  const ext = ((file.type || 'image/png').split('/')[1] || 'png').replace(/[^a-z0-9]/g, '') || 'png';
  const path = `${noteId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from(PROOF_BUCKET)
    .upload(path, file, { contentType: file.type || 'image/png' });
  if (error) throw error;
  return path;
}
