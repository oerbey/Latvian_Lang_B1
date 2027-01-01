import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { mock, test } from 'node:test';
import { voiceFile } from '../../src/lib/voice-file.js';

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));
const texts = read('data/voice/texts.json');

/** Stands in for the audio element; a test decides when a recording ends or fails. */
class FakeAudio {
  constructor() {
    FakeAudio.last = this;
    this.played = [];
  }
  play() {
    this.played.push(this.src);
    return Promise.resolve();
  }
  pause() {}
}

globalThis.Audio = FakeAudio;
globalThis.SpeechSynthesisUtterance = class {
  constructor(text) {
    this.text = text;
  }
};
globalThis.fetch = mock.fn(async () => Response.json(['abonēt', 'Cik maksā kurss?']));
const synth = { voices: [], said: [], getVoices: () => synth.voices, cancel() {} };
synth.speak = (utterance) => synth.said.push(utterance);
globalThis.speechSynthesis = synth;
const { canSay, loadVoice, say, stopVoice } = await import('../../src/lib/voice.js');
await loadVoice();
const player = FakeAudio.last;

test('every text has a recording with a name of its own', () => {
  const files = new Set(readdirSync(new URL('../../assets/voice', import.meta.url)));
  const named = new Set(texts.map((text) => voiceFile(text).split('/').at(-1)));
  assert.equal(named.size, texts.length);
  assert.deepEqual(named, files);
});

test('the texts of the exercises are recorded', () => {
  const recorded = new Set(texts);
  for (const { lv } of read('data/words.json')) assert.ok(recorded.has(lv), lv);
  for (const { text } of read('data/cat-missing/messages.json')) assert.ok(recorded.has(text));
  for (const { lv } of read('data/topic-words/sentences.json'))
    assert.ok(recorded.has(lv.replace(/[[\]]/g, '')), lv);
  for (const { questions } of read('data/phone-call/ads.json'))
    for (const { question, reply } of questions)
      assert.ok(recorded.has(question) && recorded.has(reply));
});

test('forms that only the sound of the “e” tells apart have no recording', () => {
  const recorded = new Set(texts);
  for (const form of ['nesu', 'nes', 'dzeru', 'ceru']) assert.ok(!recorded.has(form), form);
  for (const form of ['nesīšu', 'runāju', 'meklēju', 'interesējos'])
    assert.ok(recorded.has(form), form);
});

test('only a recording or a Latvian voice of the device can say a text', () => {
  synth.voices = [{ lang: 'en-US' }];
  assert.ok(canSay('abonēt'));
  assert.ok(!canSay('nesu'));
  assert.ok(!canSay(''));
  synth.voices = [{ lang: 'lv-LV' }];
  assert.ok(canSay('nesu'));
  synth.voices = [];
});

test('recordings play one after the other', async () => {
  player.played = [];
  const result = say(['abonēt', 'Cik maksā kurss?'], { rate: 0.8 });
  assert.equal(player.playbackRate, 0.8);
  player.onended();
  await new Promise(setImmediate);
  player.onended();
  assert.equal(await result, 'done');
  assert.deepEqual(
    player.played.map((src) => new URL(src).pathname.split('/').at(-1)),
    ['abonēt', 'Cik maksā kurss?'].map((text) => voiceFile(text).split('/').at(-1)),
  );
});

test('a new text cuts off the last one, and a missing file is reported', async () => {
  const first = say('abonēt');
  const second = say('Cik maksā kurss?');
  assert.equal(await first, 'stopped');
  player.onerror();
  assert.equal(await second, 'failed');
  const third = say('abonēt');
  stopVoice();
  assert.equal(await third, 'stopped');
  assert.equal(await say('nesu'), 'failed');
});

test('a text without a recording goes to the Latvian voice of the device', async () => {
  synth.voices = [{ lang: 'en-US' }, { lang: 'lv-LV', name: 'Test' }];
  const result = say('nesu');
  const utterance = synth.said.at(-1);
  assert.equal(utterance.voice.name, 'Test');
  utterance.onend();
  assert.equal(await result, 'done');
  synth.voices = [];
});
