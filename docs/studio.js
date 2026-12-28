import { icon } from './icons.js';
import { renderer } from './motion.js';
import { analyze, timing, drawWave } from './timeline.js';
import { formats, encode } from './export.js';

const $ = (id) => document.getElementById(id);
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const stamp = (s) =>
  '00:' +
  Math.floor(s * 100 + 0.001)
    .toString()
    .padStart(4, '0')
    .replace(/(..)$/, '.$1');
let color = '#ff9900',
  draw,
  pose,
  clip,
  buffer,
  original,
  source,
  ctx,
  volume;
let startedAt = 0,
  time = 0,
  raf,
  poster = true,
  busy = false,
  loading = 0;
let fileRequest = 0,
  exportRequest = 0,
  controller,
  downloadURL,
  noticeTimer;
const options = () => ({
  color,
  left: $('left').value.trim(),
  right: $('right').value.trim(),
  subtitle: $('subEnabled').checked ? $('subtitle').value.trim() : '',
});

function notice(message) {
  clearTimeout(noticeTimer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  noticeTimer = setTimeout(() => ($('toast').hidden = true), 3800);
}
function display() {
  const t = clip ? time / clip.duration : 0;
  $('seek').value = t;
  $('seek').style.setProperty('--p', t * 100 + '%');
  $('head').style.left = t * 100 + '%';
  $('track').setAttribute('aria-valuenow', time.toFixed(2));
  $('current').textContent = stamp(time);
  draw(poster || !pose ? 4.9 : pose(time));
}
function controls() {
  const paused = !source;
  $('play').innerHTML = icon(paused ? 'play' : 'pause');
  $('play').title = (paused ? '播放' : '暂停') + '（空格）';
  $('play').setAttribute('aria-label', paused ? '播放' : '暂停');
  $('play').disabled = $('download').disabled = !!loading || !clip || busy;
}
function pause() {
  cancelAnimationFrame(raf);
  if (source) {
    source.onended = null;
    source.stop();
    source.disconnect();
    source = null;
  }
  controls();
}
function seek(next, play = !!source) {
  pause();
  if (!clip) return;
  time = clamp(next, 0, clip.duration);
  poster = false;
  display();
  if (play && time < clip.duration) start();
}
function tick() {
  if (!source) return;
  time = clamp(ctx.currentTime - startedAt, 0, clip.duration);
  if (source.loop) time = Math.max(0, ctx.currentTime - startedAt) % clip.duration;
  display();
  raf = requestAnimationFrame(tick);
}
function audioContext() {
  if (!ctx) {
    ctx = new AudioContext();
    volume = ctx.createGain();
    volume.connect(ctx.destination);
    volume.gain.value = $('mute').getAttribute('aria-pressed') === 'true' ? 0 : 1;
  }
  if (ctx.state !== 'running') ctx.resume();
  return ctx;
}
function start() {
  if (loading || !clip || busy) return;
  pause();
  audioContext();
  if (poster || time >= clip.duration - 0.005) time = 0;
  poster = false;
  source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(volume);
  source.loop = $('loop').getAttribute('aria-pressed') === 'true';
  source.loopStart = clip.start;
  source.loopEnd = clip.start + clip.duration;
  source.onended = () => seek(clip.duration, false);
  startedAt = ctx.currentTime - time;
  if (source.loop) source.start(0, clip.start + time);
  else source.start(0, clip.start + time, clip.duration - time);
  controls();
  tick();
}
function toggle() {
  source ? pause() : start();
}
$('play').onclick = toggle;
$('screen').onclick = (e) => {
  if (e.target !== $('seek')) toggle();
};
$('seek').oninput = () => seek(Number($('seek').value) * (clip?.duration || 0));
$('start').onclick = () => seek(0);
$('end').onclick = () => seek(clip?.duration || 0, false);
for (const id of ['loop', 'mute']) {
  $(id).onclick = () => {
    const on = $(id).getAttribute('aria-pressed') !== 'true';
    $(id).setAttribute('aria-pressed', on);
    if (id === 'mute') {
      $('mute').innerHTML = icon(on ? 'muted' : 'volume');
      if (volume) volume.gain.value = on ? 0 : 1;
    } else if (source) start();
  };
}
function fullState() {
  const on = !!document.fullscreenElement || $('player').classList.contains('expanded');
  $('full').innerHTML = icon(on ? 'collapse' : 'expand');
  $('full').title = on ? '退出全屏' : '全屏预览';
  $('full').setAttribute('aria-label', $('full').title);
}
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if ($('player').classList.contains('expanded')) $('player').classList.remove('expanded');
    else await $('player').requestFullscreen();
  } catch {
    $('player').classList.toggle('expanded');
  }
  fullState();
};
document.onfullscreenchange = fullState;
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    $('player').classList.remove('expanded');
    fullState();
  }
  if (e.target.matches('button,input,select,a') || $('export').open) return;
  if (e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) toggle();
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    seek(time + (e.key === 'ArrowLeft' ? -1 : 1) / Number($('fps').value), false);
  }
});
let dragging = false,
  continuePlaying = false;
function scrub(e) {
  const rect = $('track').getBoundingClientRect();
  seek(((e.clientX - rect.left) / rect.width) * clip.duration, false);
}
$('track').onpointerdown = (e) => {
  if (!clip || e.button !== 0) return;
  dragging = true;
  continuePlaying = !!source;
  $('track').setPointerCapture(e.pointerId);
  scrub(e);
};
$('track').onpointermove = (e) => {
  if (dragging) scrub(e);
};
$('track').onlostpointercapture = () => {
  dragging = false;
  if (continuePlaying && time < clip.duration) start();
};

function updateStyle() {
  pause();
  poster = true;
  time = 0;
  $('subtitle').disabled = !$('subEnabled').checked;
  draw = renderer($('preview'), options());
  display();
}
function setColor(value) {
  color = value.toLowerCase();
  $('hex').textContent = color.toUpperCase();
  $('customColor').value = color;
  document
    .querySelectorAll('.swatch')
    .forEach((s) => s.setAttribute('aria-pressed', s.dataset.color === color));
  const picker = $('customColor').parentElement;
  picker.classList.toggle('active', !document.querySelector('.swatch[aria-pressed=true]'));
  picker.style.setProperty('--sw', color);
  updateStyle();
}
for (const [hex, name] of [
  ['#ff9900', '橙色'],
  ['#ff5b66', '珊瑚红'],
  ['#ff76b5', '粉色'],
  ['#a27bfa', '紫色'],
  ['#528bff', '蓝色'],
  ['#32d3aa', '薄荷绿'],
]) {
  const btn = document.createElement('button');
  btn.className = 'swatch';
  btn.innerHTML = icon('check');
  btn.title = name;
  btn.setAttribute('aria-label', name);
  btn.dataset.color = hex;
  btn.style.setProperty('--sw', hex);
  btn.onclick = () => setColor(hex);
  $('swatches').insertBefore(btn, $('customColor').parentElement);
}
for (const id of ['left', 'right', 'subtitle', 'subEnabled']) $(id).oninput = updateStyle;
$('customColor').oninput = (e) => setColor(e.target.value);

function wave() {
  if (clip) drawWave($('waveform'), clip, $('sync').checked);
}
new ResizeObserver(wave).observe($('track'));
function retime() {
  if (!clip) return;
  pose = timing(clip, $('sync').checked, Number($('fps').value));
  wave();
  display();
}
$('sync').onchange = () => {
  retime();
  if (clip && $('sync').checked && clip.hits.length < 2) notice('没有检测到清晰鼓点，已按时长均匀播放');
};
function trim() {
  pause();
  const duration = clamp(Number($('length').value), 0.5, Math.min(30, buffer.duration));
  $('length').value = +duration.toFixed(3);
  $('offset').max = Math.max(0, buffer.duration - duration);
  $('offset').disabled = buffer.duration - duration < 0.01;
  const start = clamp(Number($('offset').value), 0, buffer.duration - duration);
  $('offsetValue').textContent = start.toFixed(2) + 's';
  clip = analyze(buffer, start, duration);
  time = 0;
  poster = true;
  $('duration').textContent = stamp(duration);
  $('track').setAttribute('aria-valuemax', duration);
  $('filetime').textContent = duration.toFixed(2) + 's';
  retime();
  controls();
}
$('offset').oninput = trim;
$('length').onchange = trim;
function useAudio(decoded, name) {
  buffer = decoded;
  const custom = buffer !== original;
  $('trackname').textContent = name;
  $('trackname').title = name;
  $('check').hidden = custom;
  $('restore').hidden = !custom;
  $('trim').hidden = !custom;
  $('length').max = Math.min(30, buffer.duration);
  $('length').value = buffer.duration > 30 ? 3.4 : buffer.duration;
  $('offset').value = 0;
  trim();
  if (custom && buffer.duration > 30) notice('音频较长，已选取开头 3.4 秒，可在时间轴下方调整选段');
  else if (custom && $('sync').checked && clip.hits.length < 2) notice('未检测到明显鼓点，已按片段时长播放');
}
async function load(file) {
  if (busy) return;
  const request = ++fileRequest;
  loading = request;
  pause();
  $('drop').setAttribute('aria-busy', 'true');
  $('trackname').style.opacity = '.5';
  try {
    let decoded = original;
    if (file || !decoded) {
      const bytes = file
        ? await file.arrayBuffer()
        : await fetch('./sting.flac').then((r) => {
            if (!r.ok) throw Error('Missing local track');
            return r.arrayBuffer();
          });
      const offline = new OfflineAudioContext(2, 1, 48000);
      decoded = await offline.decodeAudioData(bytes);
      if (!file) original = decoded;
    }
    if (request !== fileRequest) return;
    if (decoded.duration < 0.5) {
      notice('音频太短，请选择至少 0.5 秒的片段');
      return;
    }
    useAudio(decoded, file?.name || '默认鼓点');
  } catch (error) {
    if (request === fileRequest)
      notice(file ? '音频解码失败，请选择可播放的音频文件' : '默认鼓点加载失败，请刷新或选择本地音频');
  } finally {
    if (request === fileRequest) {
      loading = 0;
      controls();
      $('drop').removeAttribute('aria-busy');
      $('trackname').style.opacity = '';
    }
  }
}
$('file').onchange = (e) => {
  if (e.target.files[0]) load(e.target.files[0]);
  e.target.value = '';
};
$('drop').onclick = () => $('file').click();
$('restore').onclick = () => load();
for (const event of ['dragover', 'drop'])
  document.addEventListener(event, (e) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    $('drop').classList.toggle('drag', event === 'dragover');
    if (event === 'drop' && e.dataTransfer.files[0]) load(e.dataTransfer.files[0]);
  });
document.ondragleave = (e) => {
  if (!e.relatedTarget) $('drop').classList.remove('drag');
};
$('reset').onclick = () => {
  for (const id of ['left', 'right', 'subtitle', 'quality', 'fps']) {
    const el = $(id);
    el.value = el.defaultValue ?? el.options[0].value;
  }
  $('subEnabled').checked = $('sync').checked = true;
  ['mute', 'loop'].forEach((id) => {
    if ($(id).getAttribute('aria-pressed') === 'true') $(id).click();
  });
  setColor('#ff9900');
  load();
  updateFormat();
  notice('已恢复默认设置');
};

const available = () => formats(Number($('quality').value), Number($('fps').value));
async function updateFormat() {
  const id = ++exportRequest,
    choices = await available();
  if (id === exportRequest) $('format').textContent = choices[0]?.ext.toUpperCase() || '不可用';
}
$('quality').onchange = updateFormat;
$('fps').onchange = () => {
  retime();
  updateFormat();
};
function progress(n) {
  $('progress').value = n;
  $('percentage').textContent = Math.round(n * 100) + '%';
}
function abort() {
  controller?.abort();
  $('export').close();
}
$('cancel').onclick = abort;
$('export').oncancel = abort;
$('download').onclick = async () => {
  const data = options();
  if (!data.left && !data.right && !data.subtitle) {
    notice('请至少填写一项文字');
    $('left').focus();
    return;
  }
  pause();
  busy = true;
  controls();
  controller = new AbortController();
  const { signal } = controller;
  $('exportTitle').innerHTML = icon('film') + '正在生成视频';
  $('cancel').textContent = '取消';
  $('save').hidden = true;
  progress(0);
  $('details').textContent = '正在准备编码器';
  $('export').showModal();
  const job = { options: data, clip, pose, signal, progress, ctx: audioContext(), buffer };
  try {
    for (const config of await available()) {
      const { width, height, framerate } = config.video;
      $('details').textContent =
        config.ext.toUpperCase() + ' · ' + width + ' × ' + height + ' · ' + framerate + ' FPS';
      let blob;
      try {
        blob = await encode(config, job);
      } catch (e) {
        if (signal.aborted) return;
        console.warn('Encoder unavailable', e);
        continue;
      }
      if (signal.aborted) return;
      if (downloadURL) URL.revokeObjectURL(downloadURL);
      downloadURL = URL.createObjectURL(blob);
      const filename = (data.left + data.right || 'Intro').replace(/[^\p{L}\p{N} _-]/gu, '').trim();
      $('save').download = (filename || 'Intro') + '-Intro.' + config.ext;
      $('save').href = downloadURL;
      $('exportTitle').innerHTML = icon('check') + '视频已生成';
      $('cancel').textContent = '完成';
      $('save').hidden = false;
      progress(1);
      $('save').click();
      return;
    }
    if (!signal.aborted) {
      $('export').close();
      notice('当前浏览器未能导出，请尝试使用新版 Chrome 或降低分辨率');
    }
  } finally {
    busy = false;
    controls();
  }
};
setColor(color);
load();
updateFormat();
