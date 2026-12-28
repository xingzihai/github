// Run with Node.js 22.7+ using node --test test_web.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, timing } from './docs/timeline.js';

test('selected region excludes earlier sounds and aligns the final accent', () => {
  const data = new Float32Array(5000);
  for (const i of [500, 1100, 2600, 3400]) data.fill(1, i, i + 5);
  const clip = analyze({ sampleRate: 1000, numberOfChannels: 1, getChannelData: () => data }, 1, 4);
  assert.deepEqual(
    clip.hits.map((h) => h.time),
    [0.1, 1.6, 2.4],
  );
  assert.equal(clip.channels[0].length, 4000);
  assert.equal(timing(clip, true, 60)(2.4), 2.94);
  assert.notEqual(timing(clip, false, 60)(2.4), 2.94);
});

test('silence falls back to the baseline clock', () => {
  const clip = analyze(
    { sampleRate: 1000, numberOfChannels: 1, getChannelData: () => new Float32Array(3400) },
    0,
    3.4,
  );
  assert.equal(clip.hits.length, 0);
  assert.equal(timing(clip, true, 60)(1.5), 2.395);
});

test('timing remains monotonic at all selectable frame rates', () => {
  for (const duration of [0.5, 1.17, 3.4, 15, 30]) {
    const hits = Array.from({ length: 15 }, (_, i) => ({ time: ((i + 1) * duration) / 17, strength: 0.9 }));
    for (const fps of [24, 30, 60]) {
      const pose = timing({ duration, hits }, true, fps);
      assert.equal(pose(0), 0);
      for (let n = 1; n <= duration * fps; n++) assert.ok(pose(n / fps) > pose((n - 1) / fps));
      assert.equal(pose(duration), 4.9);
    }
  }
});
