// Toast messages and haptics (vibration) used across the app.
let subs = [];
let sw = null;

export function onToast(fn) {
  subs.push(fn);
  return () => {
    subs = subs.filter((f) => f !== fn);
  };
}

// kind: 'tap' (light), 'ok' (success), 'err' (error)
export function hap(kind) {
  try {
    if (navigator.vibrate) {
      navigator.vibrate(kind === 'err' ? [30, 50, 30] : kind === 'ok' ? 14 : 8);
      return;
    }
    if (kind === 'tap') return;
    // iPhone fallback (iOS 17.4+): toggling a hidden switch gives a small tap.
    if (!sw) {
      sw = document.createElement('label');
      sw.style.cssText = 'position:fixed;left:-99px;top:0;opacity:0;pointer-events:none';
      sw.innerHTML = '<input type="checkbox" switch>';
      document.body.append(sw);
    }
    sw.click();
    if (kind === 'err') setTimeout(() => sw.click(), 90);
  } catch (e) {
    // Haptics are optional. Ignore any error.
  }
}

export function notify(msg, type = 'ok') {
  hap(type);
  const toast = { id: Date.now() + Math.random(), msg, type };
  subs.forEach((f) => f(toast));
}
