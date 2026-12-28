const paths = {
  external: 'M6 18 18 6M7 6h11v11',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  start: 'M6 5v14M19 5 9 12l10 7Z',
  end: 'M18 5v14M5 5l10 7-10 7Z',
  play: 'M7 4.5v15l12-7.5Z',
  pause: 'M6 4.7h3.5v14.6H6zM14.5 4.7H18v14.6h-3.5Z',
  loop: 'm16 2 3 3-3 3M19 5H7a4 4 0 0 0-4 4v2m5 11-3-3 3-3m-3 3h12a4 4 0 0 0 4-4v-2',
  volume: 'M11 4 6 8H3v8h3l5 4zM15 9q2.8 3 0 6m3-9q6 6 0 12',
  muted: 'M11 4 6 8H3v8h3l5 4zm5 5 6 6m0-6-6 6',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  collapse: 'M4 9h5V4m6 0v5h5M9 20v-5H4m11 5v-5h5',
  wave: 'M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-9v4',
  bolt: 'm14 2-11 12h8l-1 8 11-12h-8z',
  type: 'M4 8V4h16v4M12 4v16m-4 0h8',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  music:
    'M9 18V5l12-2v13M9 9l12-2M9 18a3.5 2.7 0 1 1-7 0 3.5 2.7 0 1 1 7 0m12-2a3.5 2.7 0 1 1-7 0 3.5 2.7 0 1 1 7 0',
  picker: 'm13 6 4-4a3.4 3.4 0 0 1 5 5l-4 4m-7-5 7 7m-5-5L4 17l-1 4 4-1 9-9',
  check: 'm5 12 4 4L19 6',
  close: 'M6 6l12 12M6 18 18 6',
  upload: 'M6 18a5 5 0 0 1-1-9.8 7 7 0 0 1 13.5.8 4.6 4.6 0 0 1-.5 9M12 21V11m-4 4 4-4 4 4',
  sliders:
    'M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9M10 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0m8 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0m-6 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  lock: 'M6 10h12q2 0 2 2v8q0 1-2 1H6q-2 0-2-1v-8q0-2 2-2zm1 0V7a5 5 0 1 1 10 0v3m-5 5v2',
  film: 'M3 4h18v16H3zM7 4v16m10-16v16M3 9h4m-4 6h4m10-6h4m-4 6h4',
};
const sizes = {
  external: 15,
  reset: 15,
  picker: 15,
  upload: 27,
  bolt: 15,
  lock: 14,
  type: 21,
  play: 20,
  pause: 18,
  check: 17,
};
export function icon(name) {
  const size = sizes[name] || 19;
  const filled = ['play', 'pause', 'start', 'end'].includes(name);
  return (
    '<svg viewBox="0 0 24 24" width="' +
    size +
    '" height="' +
    size +
    '" aria-hidden="true" stroke-width="' +
    (name === 'check' ? 2.5 : 1.9) +
    '" stroke-linecap="round" stroke-linejoin="round" stroke="currentColor" fill="' +
    (filled ? 'currentColor' : 'none') +
    '"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
document.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
