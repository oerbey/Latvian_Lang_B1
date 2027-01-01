/**
 * voice.js — says Latvian texts with the recordings in assets/voice, one at a time.
 *
 * data/voice/texts.json lists what is recorded; data/voice/README.md says how to add more. A text
 * without a recording is left to the device, but only if it has a Latvian voice: any other voice
 * would read it by the rules of another language.
 */
import { assetUrl } from './paths.js';
import { voiceFile } from './voice-file.js';

const player = typeof Audio === 'undefined' ? null : new Audio();
/** @type {Set<string>} */
let recorded = new Set();
/** Ends the text that is being said. @type {(result: 'done' | 'stopped' | 'failed') => void} */
let settle = () => {};

/** Load the list of recordings. Without it, the exercises go on with the voice of the device. */
export async function loadVoice() {
  try {
    const response = await fetch(assetUrl('data/voice/texts.json'));
    if (!response.ok) throw new Error(`Failed to load the recordings: ${response.status}`);
    recorded = new Set(await response.json());
  } catch (error) {
    console.warn(error);
  }
}

const findDeviceVoice = () =>
  globalThis.speechSynthesis?.getVoices().find(({ lang }) => lang?.toLowerCase().startsWith('lv'));

/** Whether a text can be said as Latvian here. Show no sound button otherwise. */
export const canSay = (text) => Boolean(text) && (recorded.has(text) || Boolean(findDeviceVoice()));

export function stopVoice() {
  player?.pause();
  globalThis.speechSynthesis?.cancel?.();
  settle('stopped');
}

function playRecording(text, rate) {
  player.onended = () => settle('done');
  player.onerror = () => settle('failed');
  player.src = assetUrl(voiceFile(text));
  // A new source starts at the default speed.
  player.defaultPlaybackRate = rate;
  player.playbackRate = rate;
  player.play().catch(({ name }) => settle(name === 'AbortError' ? 'stopped' : 'failed'));
}

function speakOnDevice(text, rate) {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'lv-LV';
  utterance.voice = findDeviceVoice();
  utterance.rate = rate;
  utterance.onend = () => settle('done');
  utterance.onerror = () => settle('failed');
  globalThis.speechSynthesis.speak(utterance);
}

/**
 * Say one text, or several in a row. It cuts off whatever is being said.
 * @param {string | string[]} texts
 * @param {{ rate?: number }} [options]
 * @returns {Promise<'done' | 'stopped' | 'failed'>} once it is over
 */
export async function say(texts, { rate = 1 } = {}) {
  stopVoice();
  for (const text of [texts].flat()) {
    if (!canSay(text)) return 'failed';
    const result = await new Promise((resolve) => {
      let isOver = false;
      // A late event of an earlier text must not end this one, so each text settles only once.
      settle = (outcome) => {
        if (!isOver) resolve(outcome);
        isOver = true;
      };
      if (player && recorded.has(text)) playRecording(text, rate);
      else speakOnDevice(text, rate);
    });
    if (result !== 'done') return result;
  }
  return 'done';
}
