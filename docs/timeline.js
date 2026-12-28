// Source poses use the same design clock as intro.py.
const original = [
  [0, 0],
  [0.22, 0.32],
  [0.39, 0.59],
  [0.49, 0.76],
  [0.62, 1.01],
  [0.75, 1.2],
  [0.89, 1.41],
  [1, 1.59],
  [1.14, 1.76],
  [1.29, 2.02],
  [1.5, 2.395],
  [1.68, 2.59],
  [1.98, 2.94],
  [2.45, 3.62],
  [3.4, 4.9],
];

export function analyze(buffer, start, duration) {
  const from = Math.round(start * buffer.sampleRate);
  const n = Math.round(duration * buffer.sampleRate);
  const channels = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, i) =>
    buffer.getChannelData(i).subarray(from, from + n),
  );
  const step = Math.round(buffer.sampleRate * 0.005);
  const energy = [],
    candidates = [];
  for (let i = 0; i < channels[0].length; i += step) {
    let sum = 0;
    const end = Math.min(i + step, channels[0].length);
    for (let k = i; k < end; k++) {
      for (const ch of channels) sum += ch[k] * ch[k];
    }
    const rms = Math.sqrt(sum / ((end - i) * channels.length));
    const rise = rms - energy.slice(-5).reduce((a, b) => a + b, 0) / 5;
    if (rise > 0) candidates.push({ time: i / buffer.sampleRate, rise });
    energy.push(rms);
  }
  const hits = [];
  candidates.sort((a, b) => b.rise - a.rise);
  for (const hit of candidates) {
    if (hit.rise < candidates[0].rise * 0.09 || hit.rise < 0.0001) break;
    if (hits.every((other) => Math.abs(hit.time - other.time) > 0.075)) {
      hits.push({ time: hit.time, strength: hit.rise / candidates[0].rise });
    }
  }
  return { duration, start, hits, energy, channels };
}

export function timing(clip, sync, fps) {
  const { duration, hits } = clip;
  let cues = original.map(([s, v]) => [(s * duration) / 3.4, v]);
  if (sync && hits.length >= 2) {
    const accents = hits.filter(
      (h) => h.time >= 0.42 * duration && h.time <= 0.85 * duration && h.strength >= 0.4,
    );
    const land =
      Math.round((accents.length ? Math.max(...accents.map((h) => h.time)) : 0.66 * duration) * fps) / fps;
    const anchor = original.slice(0, -2).map(([s]) => (s * land) / 1.98);
    const adjusted = anchor.map((target, i) => {
      if (i === 0 || i === anchor.length - 1) return [target, original[i][1]];
      const radius = 0.46 * Math.min(target - anchor[i - 1], anchor[i + 1] - target);
      let best = -Infinity,
        actual = target;
      for (const { time, strength } of hits) {
        const diff = Math.abs(time - target);
        const score = strength - (0.35 * diff) / radius;
        if (diff <= radius && score > best) {
          best = score;
          actual = time;
        }
      }
      const rounded = Math.round(actual * fps) / fps;
      return [Math.abs(rounded - target) < radius ? rounded : actual, original[i][1]];
    });
    cues = [...adjusted, [Math.min(land + 0.47, (land + duration) / 2), 3.62], [duration, 4.9]];
  }
  return (seconds) => {
    for (let i = 1; i < cues.length; i++) {
      const [s0, t0] = cues[i - 1],
        [s1, t1] = cues[i];
      if (seconds <= s1) return t0 + ((t1 - t0) * (seconds - s0)) / (s1 - s0);
    }
    return 4.9;
  };
}

export function drawWave(canvas, clip, sync) {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  if (!w || !h) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const c = canvas.getContext('2d');
  c.scale(ratio, ratio);
  const { duration, energy, hits } = clip;
  const unit = [0.1, 0.2, 0.25, 0.5, 1, 2, 3, 5, 10].find((d) => (d / duration) * w > 66) || 10;
  const y0 = 30,
    range = h - y0,
    middle = y0 + range / 2;
  c.font = '11px "Liberation Mono",Consolas,monospace';
  c.textBaseline = 'top';
  for (let tick = 0; (tick * unit) / 5 <= duration + 0.0001; tick++) {
    const value = (tick * unit) / 5,
      x = Math.round((value / duration) * w);
    const major = tick % 5 === 0;
    c.fillStyle = major ? '#55565e' : '#36373e';
    c.fillRect(x, major ? 16 : 20, 1, major ? 9 : 5);
    if (major) {
      c.fillStyle = '#999ba7';
      c.textAlign = tick === 0 ? 'left' : x > w - 18 ? 'right' : 'center';
      c.fillText(+value.toFixed(2) + 's', x, 0);
    }
  }
  const max = Math.max(0.00001, ...energy);
  const count = Math.floor(w / 4);
  c.fillStyle = '#ff9c23';
  for (let i = 0; i < count; i++) {
    let peak = 0;
    for (
      let j = Math.floor((i * energy.length) / count);
      j < Math.ceil(((i + 1) * energy.length) / count);
      j++
    )
      peak = Math.max(peak, energy[j] || 0);
    const height = Math.max(2.2, (range - 4) * Math.pow(peak / max, 0.48));
    const x = (i * w) / count;
    c.beginPath();
    c.roundRect(x, middle - height / 2, 2.4, height, 1.2);
    c.fill();
  }
  if (sync) {
    for (const hit of hits) {
      if (hit.strength < 0.15) continue;
      const x = (hit.time / duration) * w;
      c.fillStyle = '#ff99002b';
      c.fillRect(x - 0.5, y0, 1, range);
      c.fillStyle = '#ffac45';
      c.beginPath();
      c.moveTo(x, 22);
      c.lineTo(x + 3, 25);
      c.lineTo(x, 28);
      c.lineTo(x - 3, 25);
      c.fill();
    }
  }
}
