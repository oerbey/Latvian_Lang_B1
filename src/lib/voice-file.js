/**
 * voice-file.js — names the recording of a Latvian text. Shared by the page, which plays it, and
 * by scripts/voice, which makes it, so neither needs a table from texts to files.
 */

/** A 53-bit hash (cyrb53). It only names files; a unit test checks that no two texts share one. */
function hash(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

/**
 * @param {string} text exactly as it stands in data/voice/texts.json
 * @returns {string} path of its recording from the site root
 */
export function voiceFile(text) {
  return `assets/voice/${hash(text.normalize('NFC')).toString(36).padStart(11, '0')}.mp3`;
}
