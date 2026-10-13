const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

/** Compact idle-game number formatting: 1234 -> "1.23K". */
export function format(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '∞';
  const sign = value < 0 ? '-' : '';
  let v = Math.abs(value);
  if (v < 1000) {
    if (v === 0) return '0';
    if (v < 10) return sign + v.toFixed(Math.min(digits, 2)).replace(/\.0+$/, '');
    if (v < 100) return sign + v.toFixed(1).replace(/\.0$/, '');
    return sign + Math.floor(v).toString();
  }
  let tier = 0;
  while (v >= 1000 && tier < SUFFIXES.length - 1) {
    v /= 1000;
    tier += 1;
  }
  return `${sign}${v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0)}${SUFFIXES[tier]}`;
}

/** 3725 -> "1h 2m"; 95 -> "1m 35s". */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0s';
  const s = Math.floor(seconds % 60);
  const m = Math.floor((seconds / 60) % 60);
  const h = Math.floor(seconds / 3600);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
