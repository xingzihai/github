import * as glyph from './glyphs.js';

const tau = 2 * Math.PI;
const ramp = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
const pop = (x, k = 1.35) => 1 + (x - 1) ** 2 * ((k + 1) * (x - 1) + k);
const ease = (x) => 1 - (1 - x) ** 3;
const smooth = (x) => x * x * (3 - 2 * x);
const font = 'Arial, "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null;
const letters = (s) => (segmenter ? Array.from(segmenter.segment(s), (g) => g.segment) : Array.from(s));

function dot(c, x, y, r, color) {
  if (r <= 0) return;
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}

function recording(c, t, color) {
  const drop = ramp(t, 0.47, 0.718);
  const appear = pop(ramp(t, 0, 0.2), 1.45);
  c.save();
  c.translate(0, 182 * drop ** 2);
  c.scale(1 - 0.42 * drop ** 3, 1 - 0.96 * drop ** 3);
  dot(c, -186, 0, 57 * appear * (1 - 0.18 * Math.sin(Math.PI * ramp(t, 0.27, 0.41))), color);
  c.translate(79, 0);
  const s = pop(ramp(t, 0.04, 0.26), 1);
  c.scale(s, s);
  c.font = '900 163px ' + font;
  c.textAlign = 'center';
  c.fillStyle = color;
  c.fillText('REC', 0, 57);
  c.restore();
}

const base = new Path2D(
  'M-349-3H-61Q-58 10-42 10H42Q58 10 61-3H349C349 20 332 34 300 34H-300C-332 34-349 20-349-3Z',
);
function laptop(c, t, color) {
  const arrive = pop(ramp(t, 0.57, 0.92)),
    exit = ramp(t, 1.78, 2.1);
  const opening = pop(ramp(t, 0.723, 1.26), 1.13);
  const angle = (96 * opening * Math.PI) / 180;
  const ratio = 1 / (1 - 0.19 * Math.cos(angle)),
    w = 270 * ratio;
  c.save();
  c.globalAlpha = 1 - smooth(exit);
  c.translate(0, 35 * exit);
  c.scale(1 + 0.48 * exit ** 2, 1 + 0.48 * exit ** 2);
  c.translate(0, 192 + 28 * (1 - arrive));
  const y = -26 - 341 * Math.sin(angle) * ratio;
  if (y < -28) {
    c.beginPath();
    c.moveTo(-270, -26);
    c.lineTo(-w, y);
    c.lineTo(w, y);
    c.lineTo(270, -26);
    c.closePath();
    c.lineWidth = 28;
    c.strokeStyle = color;
    c.stroke();
    if (opening > 0.62) dot(c, 0, y, 4.2 * smooth(ramp(opening, 0.62, 0.84)), 'black');
  }
  c.scale(arrive, Math.min(1, arrive * 1.6));
  c.fillStyle = color;
  c.fill(base);
  c.restore();
}

function branch(c, t, color) {
  const join = smooth(ramp(t, 1.67, 1.94)),
    x = -53 * (1 - join),
    r = 57 * (1 - join);
  c.save();
  c.globalAlpha = 1 - smooth(ramp(t, 1.73, 1.94));
  c.scale(1 - 0.36 * join, 1 - 0.36 * join);
  c.lineWidth = 14;
  c.strokeStyle = color;
  c.beginPath();
  c.moveTo(x, 82);
  c.lineTo(x, 82 - 164 * ease(ramp(t, 1.1, 1.55)));
  c.stroke();
  c.beginPath();
  c.moveTo(x, 82);
  c.bezierCurveTo(x, 28, r, 66, r, 0);
  c.bezierCurveTo(r, -66, x, -28, x, -82);
  c.setLineDash([300 * smooth(ramp(t, 1.17, 1.62)), 400]);
  c.stroke();
  const commit = (a, b, p) => {
    dot(c, a, b, 26 * p, color);
    dot(c, a, b, 11.5 * p, 'black');
  };
  commit(x, 82, pop(ramp(t, 1, 1.22)));
  commit(r, 0, pop(ramp(t, 1.295, 1.475)) * (1 - join));
  commit(x, -82, pop(ramp(t, 1.495, 1.675)));
  c.restore();
}

const arrow = new Path2D('M0 0L3 128 34 99 54 153 80 143 59 90 101 88Z');
const triangle = new Path2D('M-44-82L91 0 -44 82Z');
function playIcon(c, t, color) {
  const press = Math.sin(Math.PI * ramp(t, 2.3, 2.49));
  const s = (1 - 0.14 * press) * (1 - ramp(t, 2.43, 2.72) ** 2);
  c.save();
  c.scale(s, s);
  c.lineWidth = 20 + 6 * smooth(ramp(t, 1.84, 2.09));
  c.strokeStyle = color;
  c.fillStyle = color;
  c.beginPath();
  c.arc(
    0,
    0,
    110 + 54 * smooth(ramp(t, 1.8, 2.14)),
    -tau / 4,
    -tau / 4 + tau * pop(ramp(t, 1.735, 2.03), 0.86),
  );
  c.stroke();
  if (t > 1.81) {
    const p = pop(ramp(t, 1.81, 2.12), 1.8);
    c.scale(p, p);
    c.rotate(-0.3 * (1 - smooth(ramp(t, 1.81, 2.1))));
    c.lineWidth = 9;
    c.stroke(triangle);
    c.fill(triangle);
  }
  c.restore();
  if (t > 2.39) {
    const ripple = ease(ramp(t, 2.39, 2.72));
    c.save();
    c.globalAlpha = 1 - ripple;
    c.lineWidth = 2 + 11 * (1 - ripple);
    c.strokeStyle = color;
    c.beginPath();
    c.arc(0, 0, 143 + 142 * ripple, 0, tau);
    c.stroke();
    c.restore();
  }
  if (t < 1.95 || t > 2.65) return;
  const flight = 1 - ease(ramp(t, 1.95, 2.36)),
    leave = ramp(t, 2.46, 2.65);
  const scale = (1 - 0.19 * press) * (1 - leave ** 2) * pop(ramp(t, 1.95, 2.12));
  c.save();
  c.translate(61 + 435 * flight + 44 * leave, 51 + 292 * flight ** 1.4 + 82 * leave);
  c.rotate(-0.24);
  c.scale(scale, scale);
  c.lineWidth = 13;
  c.strokeStyle = 'black';
  c.fillStyle = 'white';
  c.stroke(arrow);
  c.fill(arrow);
  c.restore();
}

// Cache the typeset wordmark while frames advance. Keep the original Git/Hub
// paths for the default names. Other text uses the browser's fallback fonts.
function typeset(c, left, right, subtitle) {
  c.font = '900 224px ' + font;
  const metrics = c.measureText((left === 'Git' ? '' : left) + (right === 'Hub' ? '' : right) || 'H');
  const h = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
  const size = 224 * Math.min(1, 169 / Math.max(h, 1));
  const face = '900 ' + size + 'px ' + font;
  c.font = face;
  const baseline = ((metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) * size) / 448;
  const first =
    left === 'Git'
      ? [
          { path: glyph.G, x: 0 },
          { path: glyph.i, x: 177 },
          { path: glyph.t, x: 224 },
        ]
      : [];
  let lw = left === 'Git' ? 302 : 0;
  if (!first.length)
    for (const letter of letters(left)) {
      first.push({ letter, x: lw });
      lw += c.measureText(letter).width;
    }
  const rw = right === 'Hub' ? 460 : right ? c.measureText(right).width + 52 : 0;
  const gap = lw && rw ? 20 : 0,
    width = lw + rw + gap;
  const subface = '400 77px ' + font;
  c.font = subface;
  const parts = letters(subtitle).map((letter) => ({ letter, width: c.measureText(letter).width }));
  const raw = parts.reduce((n, p) => n + p.width, 0);
  const tracking = Math.max(3, Math.min(52, (width * 0.955 - raw) / Math.max(parts.length - 1, 1)));
  const subWidth = raw + tracking * Math.max(0, parts.length - 1);
  return { first, face, baseline, lw, rw, width, parts, subface, tracking, subWidth };
}

function wordmark(c, t, options, layout) {
  const { face, baseline, first, rw, width, parts, subface, tracking, subWidth } = layout;
  const { color, right } = options;
  const scale = Math.min(1.09, 1570 / Math.max(width, 1));
  const lift = parts.length && width ? smooth(ramp(t, 2.84, 3.32)) : 0;
  c.save();
  c.translate(0, -47 * lift);
  c.scale(scale, scale);
  c.font = face;
  for (let j = 0; j < first.length; j++) {
    const item = first[j],
      start = 2.53 + (0.109 * j) / Math.max(first.length - 1, 1);
    for (const lag of [0, 0.045]) {
      const u = ramp(t, start + lag, start + lag + 0.315);
      if (!u || (!lag && t > start + 0.38)) continue;
      c.save();
      c.beginPath();
      c.rect(-width / 2 - 50, -135, width + 100, 248);
      c.clip();
      c.translate(item.x - width / 2, 202 * (1 - pop(u, 1.22)));
      c.fillStyle = lag ? 'white' : color;
      if (item.path) {
        c.translate(0, -80);
        c.fill(item.path);
      } else c.fillText(item.letter, 0, baseline);
      c.restore();
    }
  }
  const p = ramp(t, 2.685, 3.135);
  if (rw && p > 0) {
    const flip = pop(p, 1.28);
    c.save();
    c.translate((width - rw) / 2 + 115 * (1 - flip), -58 * (1 - flip));
    c.rotate(0.32 * (1 - flip));
    c.scale(Math.sin((flip * tau) / 4) * (1 + 0.017 * Math.sin(p * Math.PI)), 0.72 + 0.28 * flip);
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(-rw / 2, -109, rw, 218, 22);
    c.fill();
    const rgb = color
      .slice(1)
      .match(/../g)
      .map((v) => parseInt(v, 16));
    c.fillStyle = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 < 98 ? 'white' : 'black';
    if (right === 'Hub') {
      c.translate(-206, -80);
      c.fill(glyph.Hub);
    } else {
      c.textAlign = 'center';
      c.fillText(right, 0, baseline);
    }
    c.restore();
  }
  if (parts.length && t >= 3.04) {
    c.font = subface;
    c.fillStyle = 'white';
    c.textAlign = 'center';
    const subScale = Math.min(width ? 1 : 2, Math.max(500, width || 1024) / subWidth);
    c.translate(0, width ? 165 : 0);
    c.scale(subScale, subScale);
    let x = -subWidth / 2;
    parts.forEach((g, i) => {
      const start = 3.04 + (0.296 * i) / Math.max(1, parts.length - 1);
      const u = ramp(t, start, start + 0.272),
        s = pop(u, 1.25);
      c.save();
      c.globalAlpha = ease(u);
      c.translate(x + g.width / 2, 58 * (1 - s));
      c.rotate(-0.23 * (1 - s));
      c.scale(s, s);
      c.fillText(g.letter, 0, 20);
      c.restore();
      x += g.width + tracking;
    });
  }
  c.restore();
}

export function renderer(canvas, options) {
  const c = canvas.getContext('2d', { alpha: false });
  const layout = typeset(c, options.left, options.right, options.subtitle);
  return (t) => {
    const { color } = options;
    c.fillStyle = 'black';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.save();
    c.translate(canvas.width / 2, canvas.height / 2);
    c.scale(canvas.height / 1080, canvas.height / 1080);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (t > 0 && t < 0.718) recording(c, t, color);
    if (t > 0.57 && t < 2.1) laptop(c, t, color);
    if (t > 1 && t < 1.94) branch(c, t, color);
    if (t > 1.735 && t < 2.72) playIcon(c, t, color);
    if (t >= 2.53) wordmark(c, t, options, layout);
    c.restore();
  };
}
