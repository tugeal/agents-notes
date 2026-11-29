import { supabase, BUCKET } from './supabase';

export const slug = (s) =>
  (s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'note';

export const extOf = (url) => (url.split('?')[0].split('.').pop() || 'bin').toLowerCase();

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

// Browsers can put one image on the clipboard, as PNG.
export async function copyImage(url) {
  try {
    const png = (async () => {
      const blob = await (await fetch(url)).blob();
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      canvas.getContext('2d').drawImage(bmp, 0, 0);
      return new Promise((res, rej) =>
        canvas.toBlob((b) => (b ? res(b) : rej(new Error('png failed'))), 'image/png')
      );
    })();
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return true;
  } catch {
    return false;
  }
}

export async function saveFile(url, name) {
  try {
    const blob = await (await fetch(url)).blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    return true;
  } catch {
    return false;
  }
}

// Uploads a file to Supabase Storage and returns its public link and storage path.
export async function uploadMedia(file, clientId) {
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${clientId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: '31536000' });
  if (error) throw error;
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { path, url: data.publicUrl };
}

export function removeMedia(paths) {
  const list = (paths || []).filter(Boolean);
  if (!list.length) return Promise.resolve();
  return supabase.storage.from(BUCKET).remove(list);
}
