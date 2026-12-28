import { renderer } from './motion.js';

const supported = (encoder, config) =>
  encoder
    ?.isConfigSupported(config)
    .then((v) => v.supported)
    .catch(() => false);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Some H.264 encoders duplicate the SPS and PPS type bytes in their avcC
// metadata. Use the actual length-prefixed units in the keyframe in that case.
function normalizeAvc(chunk, meta) {
  const config = meta?.decoderConfig;
  if (!config?.description || chunk.type !== 'key') return;
  const header = new Uint8Array(config.description);
  if (header[4] !== 3 || header[5] !== 1 || header[8] !== 0x67 || header[9] !== 0x67) return;
  const bytes = new Uint8Array(chunk.byteLength);
  chunk.copyTo(bytes);
  const view = new DataView(bytes.buffer);
  let sps, pps;
  for (let pos = 0; pos + 4 < bytes.length; ) {
    const size = view.getUint32(pos);
    pos += 4;
    if (!size || pos + size > bytes.length) return;
    const type = bytes[pos] & 31;
    if (type === 7) sps = bytes.subarray(pos, pos + size);
    if (type === 8) pps = bytes.subarray(pos, pos + size);
    if (sps && pps) break;
    pos += size;
  }
  if (!sps || !pps || sps.length > 65535 || pps.length > 65535) return;
  config.description = new Uint8Array([
    1,
    sps[1],
    sps[2],
    sps[3],
    0xff,
    0xe1,
    sps.length >> 8,
    sps.length,
    ...sps,
    1,
    pps.length >> 8,
    pps.length,
    ...pps,
  ]);
}

export async function formats(height, fps) {
  const width = height === 480 ? 854 : (height * 16) / 9;
  const video = { width, height, framerate: fps, bitrate: Math.round(width * height * fps * 0.085) };
  const audio = { sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 };
  const avc = { ...video, codec: 'avc1.42002a', avc: { format: 'avc' } };
  const aac = { ...audio, codec: 'mp4a.40.2' };
  const opus = { ...audio, codec: 'opus' };
  const vp8 = { ...video, codec: 'vp8' };
  const [hasH264, hasAAC, hasOpus, hasVP8] = await Promise.all([
    supported(window.VideoEncoder, avc),
    supported(window.AudioEncoder, aac),
    supported(window.AudioEncoder, opus),
    supported(window.VideoEncoder, vp8),
  ]);
  const available = [];
  if (hasH264 && (hasAAC || hasOpus)) {
    available.push({ ext: 'mp4', video: avc, audio: hasAAC ? aac : opus });
  }
  if (hasVP8 && hasOpus) available.push({ ext: 'webm', video: vp8, audio: opus });
  if (window.MediaRecorder && HTMLCanvasElement.prototype.captureStream) {
    const mime = [
      'video/mp4;codecs=avc1.42002a,mp4a.40.2',
      'video/webm;codecs=vp8,opus',
      'video/mp4',
      'video/webm',
    ].find((t) => MediaRecorder.isTypeSupported(t));
    if (mime) available.push({ ext: mime.split(/[\/;]/)[1], video, mime });
  }
  return available;
}

export async function encode(config, job) {
  const { options, clip, pose, signal, progress } = job;
  const canvas = document.createElement('canvas');
  const { width, height, framerate: fps } = config.video;
  canvas.width = width;
  canvas.height = height;
  const draw = renderer(canvas, options);
  if (config.mime) return record(canvas, draw, config, job);
  const mp4 = config.ext === 'mp4';
  const { Muxer, ArrayBufferTarget } = mp4
    ? await import('./vendor/mp4-muxer.mjs')
    : await import('./vendor/webm-muxer.mjs');
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: mp4 ? 'avc' : 'V_VP8', width, height, frameRate: fps },
    audio: {
      codec: mp4 ? (config.audio.codec === 'opus' ? 'opus' : 'aac') : 'A_OPUS',
      sampleRate: 48000,
      numberOfChannels: 2,
    },
    firstTimestampBehavior: 'offset',
    ...(mp4 ? { fastStart: 'in-memory' } : {}),
  });
  let failure, firstAudio;
  const error = (e) => {
    failure = e;
  };
  const check = () => {
    signal.throwIfAborted();
    if (failure) throw failure;
  };
  const video = new VideoEncoder({
    error,
    output: (chunk, meta) => {
      try {
        if (mp4) normalizeAvc(chunk, meta);
        muxer.addVideoChunk(chunk, meta);
      } catch (e) {
        error(e);
      }
    },
  });
  const audio = new AudioEncoder({
    error,
    output: (chunk, meta) => {
      try {
        firstAudio ??= chunk.timestamp;
        const stamp = chunk.timestamp - firstAudio;
        if (stamp < Math.round(clip.duration * 1e6)) muxer.addAudioChunk(chunk, meta, stamp);
      } catch (e) {
        error(e);
      }
    },
  });
  try {
    video.configure(config.video);
    audio.configure(config.audio);
    const frames = Math.round(clip.duration * fps);
    const sampleCount = clip.channels[0].length;
    // Interleave PCM and video by timestamps, independent of the machine's rendering speed.
    let offset = 0;
    for (let i = 0; i < frames; i++) {
      check();
      while (video.encodeQueueSize > 6 || audio.encodeQueueSize > 12) {
        await wait(5);
        check();
      }
      const timestamp = Math.round((i * 1e6) / fps);
      draw(pose(i / fps));
      const frame = new VideoFrame(canvas, {
        timestamp,
        duration: Math.round(((i + 1) * 1e6) / fps) - timestamp,
      });
      try {
        video.encode(frame, { keyFrame: i === 0 });
      } finally {
        frame.close();
      }
      while (offset < Math.ceil(((i + 1) * sampleCount) / frames)) {
        const size = Math.min(960, sampleCount - offset);
        const data = new Float32Array(2 * size);
        data.set(clip.channels[0].subarray(offset, offset + size));
        data.set((clip.channels[1] || clip.channels[0]).subarray(offset, offset + size), size);
        const block = new AudioData({
          format: 'f32-planar',
          numberOfChannels: 2,
          sampleRate: 48000,
          numberOfFrames: size,
          timestamp: Math.round((offset * 1e6) / 48000),
          data,
        });
        try {
          audio.encode(block);
        } finally {
          block.close();
        }
        offset += size;
      }
      if (i % 5 === 0) {
        progress((0.98 * i) / frames);
        await wait(0);
      }
    }
    await Promise.all([video.flush(), audio.flush()]);
    check();
    muxer.finalize();
    return new Blob([target.buffer], { type: 'video/' + config.ext });
  } finally {
    if (video.state !== 'closed') video.close();
    if (audio.state !== 'closed') audio.close();
  }
}

// Real-time fallback for browsers without a usable WebCodecs encoder.
async function record(canvas, draw, config, { ctx, buffer, clip, pose, signal, progress }) {
  await ctx.resume();
  draw(pose(0));
  const stream = canvas.captureStream(config.video.framerate);
  const dest = ctx.createMediaStreamDestination();
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(dest);
  stream.addTrack(dest.stream.getAudioTracks()[0]);
  const packets = [];
  let recorder;
  try {
    recorder = new MediaRecorder(stream, { mimeType: config.mime, videoBitsPerSecond: config.video.bitrate });
    recorder.ondataavailable = (e) => {
      if (e.data.size) packets.push(e.data);
    };
    let error;
    recorder.onerror = (e) => {
      error = e.error || new Error('Recording failed');
    };
    const finished = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start();
    const start = ctx.currentTime;
    source.start(start, clip.start, clip.duration);
    while (ctx.currentTime - start < clip.duration) {
      signal.throwIfAborted();
      if (error) throw error;
      const time = ctx.currentTime - start;
      draw(pose(time));
      progress(time / clip.duration);
      await wait(1000 / config.video.framerate / 2);
    }
    recorder.stop();
    await finished;
    if (error || !packets.length) throw error || new Error('Empty recording');
    return new Blob(packets, { type: 'video/' + config.ext });
  } finally {
    if (recorder?.state === 'recording') recorder.stop();
    try {
      source.stop();
    } catch {}
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
  }
}
