import { characterTraitsMatchProgress } from './character-traits-match.js';
import { characterTraitsExpansionProgress } from './character-traits-expansion.js';
import { characterTraitsProgress } from './character-traits.js';
import { week1Progress } from './week1.js';
import { englishLatvianArcadeProgress } from './english-latvian-arcade.js';
import { travelTrackerProgress } from './travel-tracker.js';
import { decl6DetectiveProgress } from './decl6-detective.js';
import { dutyDispatcherProgress } from './duty-dispatcher.js';
import { mainiVaiMainiesProgress } from './maini-vai-mainies.js';
import { passiveLabProgress } from './passive-lab.js';
import { endingsBuilderProgress } from './endings-builder.js';
import { conjugationSprintProgress } from './conjugation-sprint.js';
import { formFactoryProgress } from './form-factory.js';
import { formFactoryV2Progress } from './form-factory-v2.js';
import { prefixedComingVerbsProgress } from './prefixed-coming-verbs.js';
import { similarWordGroupsProgress } from './similar-word-groups.js';
import { sentenceSurgeryProgress } from './sentence-surgery-passive.js';
import { formFactoryV3Progress } from './form-factory-v3.js';
import { darbibasVardiV2Progress } from './darbibas-vardi-v2.js';
import { darbibasVardsProgress } from './darbibas-vards.js';
import { flashCardsProgress } from './flash-cards.js';
import { dailyReviewProgress } from './daily-review.js';
import { ledusIetProgress } from './ledus-iet.js';
import { phoneCallProgress } from './phone-call.js';
import { catMissingProgress } from './cat-missing.js';
import { alreadyDoneProgress } from './already-done.js';
import { marketDayProgress } from './market-day.js';
import { wordQuestProgress } from './word-quest.js';

const adapters = new Map([
  ['word-quest', wordQuestProgress],
  ['darbibas-vards', darbibasVardsProgress],
  ['darbibas-vardi-v2', darbibasVardiV2Progress],
  ['form-factory-v3', formFactoryV3Progress],
  ['sentence-surgery-passive', sentenceSurgeryProgress],
  ['similar-word-groups', similarWordGroupsProgress],
  ['prefixed-coming-verbs', prefixedComingVerbsProgress],
  ['conjugation-sprint', conjugationSprintProgress],
  ['form-factory', formFactoryProgress],
  ['form-factory-v2', formFactoryV2Progress],
  ['endings-builder', endingsBuilderProgress],
  ['passive-lab', passiveLabProgress],
  ['maini-vai-mainies', mainiVaiMainiesProgress],
  ['duty-dispatcher', dutyDispatcherProgress],
  ['decl6-detective', decl6DetectiveProgress],
  ['travel-tracker', travelTrackerProgress],
  ['character-traits-match', characterTraitsMatchProgress],
  ['character-traits-expansion', characterTraitsExpansionProgress],
  ['character-traits', characterTraitsProgress],
  ['week1', week1Progress],
  ['english-latvian-arcade', englishLatvianArcadeProgress],
  ['flash-cards', flashCardsProgress],
  ['market-day', marketDayProgress],
  ['ledus-iet', ledusIetProgress],
  ['phone-call', phoneCallProgress],
  ['cat-missing', catMissingProgress],
  ['already-done', alreadyDoneProgress],
  ['daily-review', dailyReviewProgress],
]);

export const CLOUD_PROGRESS_GAME_IDS = Object.freeze([...adapters.keys()]);

/** Adapters enable API contracts; the registry records the separate game/UI rollout. */
export function getProgressAdapter(gameId) {
  return adapters.get(gameId) || null;
}
