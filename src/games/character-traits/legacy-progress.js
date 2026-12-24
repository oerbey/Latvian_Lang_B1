import { characterTraitsProgress } from '../../lib/progress/character-traits.js';

/** Earlier browser saves held only the last round result; it stays with the guest. */
export function readLegacyCharacterTraits(storage, userId) {
  if (userId !== null) return null;
  try {
    const saved =
      JSON.parse(storage.getItem('llb1:progress'))?.games?.['character-traits']?.data?.lastResult ??
      JSON.parse(storage.getItem('characterTraits:lastResult'));
    if (!saved || typeof saved !== 'object') return null;
    const { mode, correct, total, percent } = saved;
    const data = {
      ...characterTraitsProgress.createDefault(),
      lastResult: { mode, correct, total, percent },
    };
    if (characterTraitsProgress.validate(data) !== null) return null;
    return { data, revision: null, pending: false };
  } catch {
    return null;
  }
}
