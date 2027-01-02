/**
 * player.js — plays one voice message that can be paused and moved through.
 *
 * src/lib/voice.js says a text from start to end; a message of a quarter of a minute needs more.
 */
import { assetUrl } from '../../lib/paths.js';
import { voiceFile } from '../../lib/voice-file.js';

/** How far the two buttons and the arrow keys move, in seconds: about one sentence. */
export const SKIP = 3;

/** @param {number} seconds */
export const formatTime = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/**
 * @param {{ onChange: () => void, onFail: () => void }} listeners onChange: the sound has started,
 *   stopped or moved, or its length is known; onFail: the recording cannot be played
 */
export function createPlayer({ onChange, onFail }) {
  const audio = new Audio();
  audio.preload = 'auto';
  for (const type of ['durationchange', 'play', 'pause', 'ended', 'seeked', 'error'])
    audio.addEventListener(type, onChange);

  const getDuration = () => (Number.isFinite(audio.duration) ? audio.duration : 0);

  function moveTo(time) {
    audio.currentTime = Math.min(Math.max(time, 0), getDuration());
    onChange();
  }

  return {
    read: () => ({
      isPlaying: !audio.paused && !audio.ended && !audio.error,
      time: audio.currentTime,
      duration: getDuration(),
    }),

    /** Load a message, which then waits at its start. */
    open(text) {
      audio.pause();
      audio.src = assetUrl(voiceFile(text));
    },

    async play() {
      // Without this, a recording that could not be loaded once would never be asked for again.
      if (audio.error) audio.load();
      try {
        await audio.play();
      } catch (error) {
        // Pausing or opening another message before the sound has started is no failure.
        if (error.name !== 'AbortError') onFail();
      }
    },

    pause: () => audio.pause(),

    stop() {
      audio.pause();
      audio.currentTime = 0;
    },

    moveTo,
    skip: (direction) => moveTo(audio.currentTime + direction * SKIP),

    setRate(rate) {
      // A new source starts at the default speed.
      audio.defaultPlaybackRate = rate;
      audio.playbackRate = rate;
    },
  };
}
