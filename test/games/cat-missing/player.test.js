import assert from 'node:assert/strict';
import { test } from 'node:test';
import { voiceFile } from '../../../src/lib/voice-file.js';

/** Stands in for the audio element, with a recording of twelve seconds. */
class FakeAudio extends EventTarget {
  constructor() {
    super();
    FakeAudio.last = this;
    Object.assign(this, { paused: true, ended: false, error: null, currentTime: 0, loads: 0 });
    this.duration = NaN;
  }
  load() {
    this.loads += 1;
    this.error = null;
  }
  play() {
    this.paused = false;
    return this.failure ? Promise.reject(this.failure) : Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

globalThis.Audio = FakeAudio;
const { createPlayer, formatTime, SKIP } = await import('../../../src/games/cat-missing/player.js');

function setup() {
  const calls = { changes: 0, fails: 0 };
  const player = createPlayer({
    onChange: () => (calls.changes += 1),
    onFail: () => (calls.fails += 1),
  });
  return { player, calls, audio: FakeAudio.last };
}

test('a time is shown in minutes and seconds', () => {
  assert.deepEqual([0, 4.9, 12, 75].map(formatTime), ['0:00', '0:04', '0:12', '1:15']);
});

test('a message waits at its start and has no length until it is known', () => {
  const { player, calls, audio } = setup();
  player.open('Cik maksā kurss?');
  assert.ok(audio.src.endsWith(voiceFile('Cik maksā kurss?')));
  assert.deepEqual(player.read(), { isPlaying: false, time: 0, duration: 0 });
  audio.duration = 12;
  audio.dispatchEvent(new Event('durationchange'));
  assert.equal(player.read().duration, 12);
  assert.equal(calls.changes, 1);
});

test('the sound goes on where it was paused, and stopping goes back to the start', async () => {
  const { player, audio } = setup();
  audio.duration = 12;
  await player.play();
  audio.currentTime = 5;
  assert.ok(player.read().isPlaying);
  player.pause();
  assert.deepEqual(player.read(), { isPlaying: false, time: 5, duration: 12 });
  await player.play();
  assert.equal(player.read().time, 5);
  player.stop();
  assert.deepEqual(player.read(), { isPlaying: false, time: 0, duration: 12 });
});

test('moving stays within the message', () => {
  const { player } = setup();
  player.skip(1);
  assert.equal(player.read().time, 0);
  FakeAudio.last.duration = 12;
  player.moveTo(6);
  player.skip(1);
  assert.equal(player.read().time, 6 + SKIP);
  player.skip(1);
  player.skip(1);
  assert.equal(player.read().time, 12);
  player.moveTo(1);
  player.skip(-1);
  assert.equal(player.read().time, 0);
});

test('a recording that fails is reported and asked for again the next time', async () => {
  const { player, calls, audio } = setup();
  audio.failure = Object.assign(new Error('no'), { name: 'NotSupportedError' });
  await player.play();
  assert.equal(calls.fails, 1);
  audio.error = { code: 4 };
  assert.equal(player.read().isPlaying, false);
  audio.failure = null;
  await player.play();
  assert.deepEqual([audio.loads, calls.fails], [1, 1]);
  audio.failure = Object.assign(new Error('paused'), { name: 'AbortError' });
  await player.play();
  assert.equal(calls.fails, 1);
});

test('a slower speed also holds for the next message', () => {
  const { player, audio } = setup();
  player.setRate(0.8);
  assert.deepEqual([audio.playbackRate, audio.defaultPlaybackRate], [0.8, 0.8]);
});
