import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// False until the two environment variables are set (see README).
export const configured = Boolean(url && key);

export const supabase = createClient(
  url || 'http://localhost:54321',
  key || 'missing-key'
);

// Storage bucket that holds note images and videos.
export const BUCKET = 'note-media';

// Private storage area for proof screenshots. Only signed-in, approved people can open them.
export const PROOF_BUCKET = 'note-proof';
