// Compares two saved versions of a note and lists what changed, in plain terms.
const key = (b) => `${b.t}|${b.v}`;

export function describeChanges(prev, cur) {
  const out = [];
  if (!prev) return out;

  if ((prev.title || '') !== (cur.title || '')) {
    out.push({ kind: 'title', from: prev.title || '', to: cur.title || '' });
  }
  if ((prev.special_notes || '') !== (cur.special_notes || '')) {
    out.push({ kind: 'special', from: prev.special_notes || '', to: cur.special_notes || '' });
  }

  const a = prev.blocks || [];
  const b = cur.blocks || [];

  // Anything that appears in both versions is unchanged, wherever it sits.
  const removed = [...a];
  const added = [];
  for (const blk of b) {
    const i = removed.findIndex((x) => key(x) === key(blk));
    if (i >= 0) removed.splice(i, 1);
    else added.push(blk);
  }

  // A removed text next to an added text is treated as an edit of that text.
  const rt = removed.filter((x) => x.t === 'text');
  const at = added.filter((x) => x.t === 'text');
  const pairs = Math.min(rt.length, at.length);
  for (let i = 0; i < pairs; i++) out.push({ kind: 'reply-edited', from: rt[i].v, to: at[i].v });
  rt.slice(pairs).forEach((x) => out.push({ kind: 'reply-removed', v: x.v }));
  at.slice(pairs).forEach((x) => out.push({ kind: 'reply-added', v: x.v }));
  removed.filter((x) => x.t !== 'text').forEach((x) => out.push({ kind: 'media-removed', t: x.t, v: x.v }));
  added.filter((x) => x.t !== 'text').forEach((x) => out.push({ kind: 'media-added', t: x.t, v: x.v }));

  if (!removed.length && !added.length && a.some((x, i) => key(x) !== key(b[i]))) {
    out.push({ kind: 'reordered' });
  }
  return out;
}
