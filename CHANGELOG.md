# Changelog

Notable changes to Latvian_Lang_B1 are recorded here. Tracking starts on
2026-09-06; earlier development remains available in Git history and `progress.md`.

## Maintaining this log

- Add an entry under **Unreleased** in the same change as meaningful application,
  data, infrastructure, or development-tooling work.
- Group entries under **Added**, **Changed**, **Fixed**, **Removed**, or
  **Security**, using only the categories needed.
- Describe the resulting behavior and any migration or configuration action.
  Link to detailed documentation when useful; keep plans in the relevant status
  document rather than recording them as completed changes.
- When releasing, move the entries into a dated section (`YYYY-MM-DD`), include
  a version or commit reference if available, and leave a fresh Unreleased section.
  Record deployment separately when it differs from the release date.
- Never include credentials, secret values, or private player data.

## Unreleased

### Added

- A recorded Latvian voice. Almost 5,000 words, verb forms, sentences and phone questions are stored in `assets/voice`, so the sound no longer depends on the device. Vārdu kartītes says the word and its sentence, Zvans par sludinājumu the question and its answer, and both Darbības Vārdi exercises and the character trait pairs their words. The voice is Aivars for Piper (CC0). No native speaker has checked the recordings yet.
- Recordings are made by the workflow **Record voice** on a feature branch whenever `npm run build:voice` finds new texts. `data/voice/README.md` says how. `npm run validate:data` stops a text without a recording.
- Kaķis pazudis, a listening game. Four neighbours leave voice messages about where they looked for a cat. The learner marks two claims about each message as true, false or not mentioned, as in the listening part of the B1 exam. Two right marks cross the places of that neighbour off a map, and the one place left is where the cat is. With help, messages can be repeated and slowed down, and the claims are translated; the exam level plays each message twice. Every message can be read at the end. It has 30 messages with 60 claims in `data/cat-missing/messages.json`, follows the account, and brings back messages that went wrong. The home page has the new category “Klausīšanās”. No native speaker has read the messages yet.
- A wrong answer says why it is wrong, in Latvian, English and Russian. Conjugation Sprint names the person, tense or verb of the chosen form and the ending that was needed, for example “‘mēģinās’ goes with ‘viņš/viņa’. With ‘es’, the future ends in -šu.” For the conditional it says that every person has the same ending. The same kind of reason is now in Darbības Vārdi V2, all three versions of Form Factory, Galotņu veidotājs, Kas ir manā mājā?, Travel Tracker, Maini vai mainies?, Passive Voice Builder, Kas jādara kam?, Nākt ar priedēkļiem and Līdzīgo formu treniņš. Most reasons are built from facts in the data by `src/lib/why.js`, so a new item needs no translated explanation. No native speaker has read the new Latvian texts yet.
- Conjugation Sprint asks for the conditional, such as “runātu” and “mācītos”. It is a fourth choice in the settings and part of the random mix, for every verb of `data/words.json` that has forms. `src/lib/verb-forms.js` builds the form from the infinitive, so a new verb needs no extra data.
- Jau izdarīts!, sentences that need a compound tense or a command. A compound tense has two gaps: the form of “būt” (esmu, biju, būšu, būtu) and the participle, which agrees with the person. Commands are for “tu”, “jūs”, another person with “lai”, or “mēs”. After a mistake the rule is explained before a second try. It has 76 sentences in `data/already-done/sentences.json`, follows the account, and brings back sentences that went wrong. No native speaker has read the sentences yet.
- `scripts/verb-forms/check-forms.mjs` compares these forms with verb tables, tagged texts and the stems of Tēzaurs, and fails when one is wrong or unconfirmed.
- A hundred of the most common Latvian words that the app lacked: 79 nouns in the new topic “Biežākie vārdi”, 8 adjectives and 13 verbs, such as “saprast” and “turpināt”. They were chosen by how common they are in a balanced collection of Latvian texts and in film subtitles, and passed the same dictionary checks as the earlier words. Each has an example sentence with English and Russian translations. Vārdu kartītes, Word Catcher, Galotņu veidotājs and the word pairs of Pārvietošanās ar priedēkļiem use the nouns and adjectives, and every exercise that reads `data/words.json` uses the verbs. No native speaker has read the sentences yet.
- In Vārdu kartītes the 13 new verbs show their example sentence, as the everyday words do.
- `scripts/topic-words/check-words.mjs` also checks verbs, and nouns such as “ūdens”. It now reads English translation tables that it used to skip, so it refuses fewer words.
- Dienas atkārtojums, a daily review of ten mixed questions. It brings back verbs, everyday words, verb forms and endings that were practised in Darbības Vārdi, Darbības Vārdi V2, Vārdu kartītes, Conjugation Sprint or Galotņu veidotājs: mistakes and items whose day has come first, and new ones only to fill the ten. Right answers rest 1, 3, 7, 21 and then 60 days, and mistakes return the next day and once more at the end of the round. The answer is chosen at first and typed once an item is known well, where a missing mark costs only a second look. It follows the account, reads what was practised on other devices, and stands first on the home page once something has been practised.
- Conjugation Sprint and Galotņu veidotājs remember their latest 400 answers by form, so the daily review can bring missed ones back. Progress saved before this still opens.
- Ninety more everyday words, 150 in all, with five new topics: family and people, nature and weather, free time and culture, state and society, and communication and media. Fifteen of them are adjectives. They passed the same dictionary checks as the first sixty and can be used in the same exercises.
- Every everyday word has an example sentence with English and Russian translations, in `data/topic-words/sentences.json`. In Vārdu kartītes the back of the card shows it, with the main forms of the word. The new front “Teikums” shows the sentence without its word, so the learner recalls the word in the right form. Cards without a sentence then start with the translation. No native speaker has read the sentences yet.
- Ledus iet! has 24 more sentences, 73 in all. They use the everyday words, and `npm run build:topic-words` fills in the forms of those nouns.
- Galotņu veidotājs covers the 2nd and 5th declension and nouns in -š, so it has 149 of the 150 everyday words instead of 45. Where the end of the stem changes, as in “ledusskapis, ledusskapja”, the changed stem is shown and the explanation names the change. Its saved progress may take up to 64 KB, because more forms are counted.
- Sixty everyday words in six topics: home, health, getting around, services and money, work and education, and adjectives. They are the new set “Ikdienas vārdi” in Vārdu kartītes, can be chosen for the word pairs of Pārvietošanās ar priedēkļiem in its settings (the choice stays in the browser), and appear in Word Catcher. Galotņu veidotājs has 45 of them; its ending tables do not cover the other 15.
- Topic words are checked before they are added. `scripts/topic-words/check-words.mjs` refuses a word unless open dictionaries confirm its forms and translations, and `npm run validate:data` stops one that was never confirmed. `data/topic-words/README.md` explains how to add more. The footer of every page credits the sources.
- Tirgus diena, a market game. The learner has a shopping list of five things and a budget, compares two sellers whose prices are given in words, orders with the right case forms, such as “divus kilogramus ābolu”, and pays the sum the seller says. Too many expensive choices leave no money for the rest of the list. It has 39 goods in `data/market-day/products.json`, follows the account, and brings back goods that went wrong.
- Ledus iet!, a river crossing. A sentence has a gap, three ice floes carry forms of the missing adjective or noun, and only the one that agrees holds. A wrong floe cracks, costs one of three lives and explains the rule before the next try. The Gauja trains indefinite endings, the Lielupe definite ones after “šis” and “tas”, and the Daugava both. It has 49 sentences in `data/ledus-iet/sentences.json`, follows the account, and brings back sentences that went wrong.
- The river of Ledus iet! flows. A drawn cat jumps from floe to floe, a wrong floe breaks in two under it, the view follows it across, and the bank ahead comes closer until the last jump lands on it. Each river has its own bank. The river can be stopped in the settings, and with reduced motion nothing moves.
- Zvans par sludinājumu, phone calls that train full questions, as in the speaking part of the B1 exam. Four details of an ad are smudged, and the learner builds a question from word tiles to find out each one. Two tiles do not belong and name the rule they break. A right question is answered and fills in the ad. Every question takes a bar of the battery, and the call ends when it is empty. The right words in an order that is not listed cost nothing. The exam level hides the translation and adds “vai”, which the exam does not allow in this task. It has 15 ads with 60 questions in `data/phone-call/ads.json`, follows the account, and brings back ads with questions that went wrong. The home page has the new category “Runāšana”.
- Vārdu kartītes, a flash card exercise with three sets: verbs, movement verbs with prefixes, and character traits. The learner turns a card and says whether they knew it. Missed cards return in the same round, and known ones after 1, 3, 7 and 21 days. The back shows the present and past forms of a verb, or how a prefixed verb is built. Cards start with the Latvian word or with the translation, and can be swiped on a phone. Progress follows the account and feeds the daily review on the home page.
- The flash cards leave out six rare reflexive verbs of `data/words.json`, listed in `src/games/flash-cards/skipped-words.js`. The other exercises still use them.
- One language setting for the whole site. The LV, EN and RU buttons in the header (in the menu on phones) change every page, and the choice is remembered in the browser. A first visit follows the browser's language, or English when that is none of the three. Changing it during a round asks first.
- Every exercise and Word Quest can be read in Latvian, English and Russian. Most had one language, or a mix. Exercise names, example sentences and the explanations stored with the exercise data are unchanged.
- The home page suggests one exercise to review today: reviews that are due, then words matched wrongly, then results under 70%, then what was not practised for a week. It uses the progress of this browser or the signed-in account, and skips exercises already practised today.
- The home page offers up to three exercises played last, from this browser or the signed-in account. First-time visitors see a starting point instead.
- The home page lists Rakstura īpašības — pāri (paplašināta), which was missing.

### Changed

- The places on the map of Kaķis pazudis have their Latvian names on every version of the site, with a small English or Russian translation in the level with help. The feedback names them in Latvian too.
- A message in Kaķis pazudis has a bar that shows how much has been played. It can be paused and moved with the bar, two buttons that go 3 seconds back or forward, or the arrow keys. The list of messages at the end of a round has the same bar. In the level “Kā eksāmenā” the bar cannot be moved until the answers are checked, as each message can be heard twice.
- Darbības Vārdi 2 no longer says the form it asks for. It says the word at once when the question shows it, and otherwise after the answer.
- Played recordings are kept on the device in a cache of their own, which new versions of the site leave alone. The offline copy itself does not grow by the 23 MB of all recordings.
- Explanations that existed only in English follow the language of the site, also in the Word Quest battles that share their data. Meanings in Līdzīgo formu treniņš, Nākt ar priedēkļiem and the prefix battle of Word Quest have Russian translations. In the exercise data, `why` and `cue` replace the English `explain` texts.
- `data/words.json` lists each of its 300 verbs once. Twenty-two stood there two or three times, seven of them with different translations. Results, fixed sets and open boards of Darbības Vārdi that name a removed row move to the one that stayed.
- The words were checked against Latvian dictionaries (Tēzaurs and LLVV). `data/words.json` loses 45 verbs that do not exist, are misspelt copies or are dialect words with another meaning, and 26 verbs get the right forms, spelling or translation. Saved results of a removed or renamed verb no longer count towards coverage; lifetime totals stay. The source workbook `data/latvian_words_with_translations.xlsx` is encrypted and still has the old words, so correct it before running `npm run build:data`.
- Kas ir manā mājā?, Travel Tracker, Kas jādara kam?, Galotņu veidotājs, Ciešamās kārtas laboratorija, Nākt ar priedēkļiem and Pārvietošanās ar priedēkļiem have corrected answers, sentences and translations. For example, “uz govīm”, “aiz durvīm” and “nolikt uz plīts” are now right, and Travel Tracker accepts every right prefix in seven sentences.
- Every exercise uses the colours of the home page, light and dark. Most still had the old cream and brown palette, and some had their own accent colour. Word Quest's background matches too.
- The home page shows the versions of Darbības Vārdi, Form Factory and Rakstura īpašības — pāri together, one card for each with a line about every version.
- Translations of practice words follow the site's language. With the site in Latvian, each exercise still offers English or Russian. This replaces the separate language settings of My Progress and Sentence Surgery.
- Word Quest translates verbs and prefixes into Russian when the site is in Russian.
- Exercises use the same words for the same things, such as sync messages, buttons and results.
- Every exercise has the same screen order. Twenty share its code: Darbības Vārdi, Pārvietošanās ar priedēkļiem, both Rakstura īpašības — pāri exercises, Travel Tracker, Kāds es esmu?, Conjugation Sprint, Form Factory (all three versions), Darbības Vārdi V2, Galotņu veidotājs, Kas jādara kam?, Kas ir manā mājā?, Word Catcher, the Word Quest battles, Maini vai mainies?, Passive Voice Builder, Nākt ar priedēkļiem and Līdzīgo formu treniņš. The question and every answer fit on a phone without scrolling. Score, feedback and Next are always in the same place, and settings, instructions, statistics and word maps open in a side panel.
- Exercises with rounds are left with a button in the side panel. Escape now closes the panel instead of ending the round.
- The matching boards (Darbības Vārdi, both Rakstura īpašības — pāri, Pārvietošanās ar priedēkļiem) use real buttons in two columns. They count found pairs and mistakes, mark both cards of a mistake, keep its explanation on screen, and offer the next board when every pair is found.
- Pārvietošanās ar priedēkļiem is no longer drawn on a canvas, so it can be read by screen readers and used with the keyboard. A prefix answer stays with its explanation until Next. The keys are 1–5 for a prefix, N next, M mode, R new round, D number of pairs and H settings.
- Travel Tracker answers with one tap on a form. Typing is a second way, the number keys work too, and the third mistake shows the answer. The map is cropped to the cities, and its Russian texts are now in Russian.
- Kas ir manā mājā? shows its house as eleven room buttons instead of a drawn map with a walking detective. One tap searches a room. The arrow keys move between rooms, and the clock stops while the instructions are open.
- Word Catcher shows the English prompt above the field instead of drawing it on the canvas, and has a field sized for phones. Each phrase falls in its own lane, feedback names the correct translation, and the game waits while the instructions are open.
- Word Quest battles show the question first, without the animated opponent. After the last life the explanation stays until the learner moves on.
- Galotņu veidotājs keeps typing behind “Ieraksti pilno formu” on phones, so the keyboard no longer covers the endings. The rule table marks the form that was asked for.
- After a mistake, Conjugation Sprint and Kāds es esmu? wait for Next, so the correct answer can be read. Correct answers in Conjugation Sprint still move on by themselves, and its timer pauses while the settings are open.
- Maini vai mainies?, Form Factory, Nākt ar priedēkļiem and Līdzīgo formu treniņš offer to start again after the last question.
- The header is one row on every page: Home, Exercises, My Progress, the account button and the theme toggle. On phones the links open from a menu button. It follows the page's language and stays in view while scrolling.
- Account messages appear in the header only when they need attention.
- The home page is a short introduction followed by compact exercise cards that can be filtered by skill. Travel Tracker and Pārvietošanās ar priedēkļiem moved to a new Prefixes group.
- Home page pictures load as small WebP files, about 50 kB in total instead of 3.7 MB.
- The home page, footer and My Progress take exercise names from the same registry.

### Removed

- Pārvietošanās ar priedēkļiem no longer has a Previous button or a running clock. The time appears when a round ends and in the exported results.
- Unused Passive Voice Builder pictures.
- The full-screen and walking controls of Kas ir manā mājā?, which the room buttons replace.
- The home page sections Skill Tracks and By the Numbers, whose counts were out of date.

### Fixed

- On small phones the last words of a question in Zvans par sludinājumu no longer end up partly below the screen when the page font arrives late.
- No exercise reads Latvian with the voice of another language any more. Without a recording or a Latvian voice on the device, the sound button stays hidden. This leaves out present and past forms of verbs such as “nest”, where the spelling does not show how the “e” sounds.
- Zvans par sludinājumu scrolls to the words of a new question on short phones. Long questions used to open with the last row of words below the screen.
- In Darbības Vārdi, “Jauns komplekts” replaces the words of a fixed set. It used to deal the same words again, and nothing else on the page could change them. Results and statistics stay.
- On phones, an explanation that was partly behind the Next button is moved above it.
- Pressing Next before the page has finished scrolling to an explanation no longer leaves the new question behind the site header.
- Screen readers read Latvian words with Latvian pronunciation when the site is in English or Russian.
- Word Quest shows during a battle and on its result screen when progress is not being saved, with a button to try again. The warning was only on the title screen.
- Answers that could not be stored for a while are kept when browser storage works again. If another tab has stored different progress meanwhile, the learner chooses which to keep. The browser also asks before closing a tab that holds the only copy.
- A slow account no longer blocks an exercise. After six seconds the learner can play on with the progress of this browser, and different cloud progress still brings up the choice between the two. A request without an answer is tried again after 30 seconds.
- Accepting an update reloads only that tab. Other tabs keep their round and show their own reload button.
- Līdzīgo formu treniņš mixes its questions, which used to follow the order of the word guide. A saved round keeps its order.
- My Progress keeps the label for answers waiting to sync when part of the account is unavailable.
- Sentence Surgery stays centred when the Bootstrap stylesheet cannot be loaded.
- Five exercise pages no longer contain their progress choice window twice.
- The first visit no longer reloads the page by itself after a few seconds, which could interrupt a round.
- The matching boards accept either card when two words have the same translation. One of them used to count as a mistake.
- Form Factory no longer gives the answer away: its example sentence appears after answering instead of before.
- Nākt ar priedēkļiem mixes the answers. The correct one was always first.
- In Conjugation Sprint, pressing Enter on an answer or button no longer also skips the question.
- Labels in the Kāds es esmu? summary and other small text are no longer stretched on touch screens.
- Long Latvian phrases in Word Catcher are shrunk to fit instead of being cut off.
- Darbības Vārdi V2 translates the open question when the language changes in the middle of a round.
- In Word Quest, a tap on the start button is no longer lost when the saved progress arrives at the same moment.
- The phone menu opens above the page. On themed exercise pages the content used to cover it.
- Exercise pages no longer leave an empty strip below the header.
- The Word Quest pop-up windows scroll on small phones instead of losing their top.
- The page itself scrolls again. A nested scroller inside the page body could keep a phone's address bar from hiding.
- Form Factory opens at its title on phones instead of scrolling down to the first answers.
- Kas jādara kam? opens with a clear prompt and the Start button in view. During a round the Next button stays on screen and the recipients are more compact on phones.
- Text that was too faint is readable: Conjugation Sprint labels in dark mode, the Kas ir manā mājā? intro in light mode, footers, and buttons and labels in several exercises.
- The Rakstura īpašības — pāri instructions no longer collapse into a one-word column, and the question word in Rakstura īpašības is no longer clipped.
- Menu links, footer links and small controls are easier to tap on phones.
- The home page no longer loads the canvas game script, which raised an error there.
- Remove a leftover merge marker in `styles.css` that disabled the rule after it.
- The Sentence Surgery browser test picks its answers by exact match, so it no longer fails at random.

## 2026-12-28 — Similar word choices and full-storage recovery (`5e7f50f`)

Deployed through the manually approved Azure workflow on 2026-12-28. The owner
confirmed that production works the same day.

### Fixed

- Similar Word Groups now varies the position of the correct answer instead of listing the choices in question order.
- An exercise no longer freezes when browser storage fills up mid-game. Play continues with a "not saved" message, and saving resumes once there is room.

## 2026-12-27 — Progress sync across all exercises (`38fcc9e`)

Deployed through the manually approved Azure workflow on 2026-12-27. The owner
confirmed the production checks the same day.

### Fixed

- A sign-in that recovers is now picked up by the exercises as well as the header. While an account cannot be verified, exercises warn that answers are saved only as guest progress.
- My Progress no longer reports answers as saved while they still wait to upload.
- An older cloud response can no longer silently replace a newer saved result.
- A damaged or blocked browser save no longer stops an exercise from opening; the unreadable record is kept unless the learner chooses to start over.
- Resetting a locked matching set clears the old cards.
- Reconnecting no longer restarts an active Conjugation Sprint.
- Exercises open offline after a visit to the home page alone.
- Older Word Quest saves now appear on My Progress.
- Sentence Surgery now varies the position of the correct answer instead of always listing it first.
- Choosing to start over after a damaged, blocked or full browser save now works in every exercise. If nothing can be stored, play continues with a clear "not saved" message, and clicking twice no longer risks a false progress conflict.
- Darbības Vārdi no longer leaves an account's board on screen after sign-out when the guest save is damaged.
- My Progress follows answers saved or uploaded in another tab.
- Starting a trait-pair game after resetting its locked set deals a new set instead of an empty board.
- The offline worker installs on GitHub Pages again. It required the sign-in library, which only the Azure sites have, so returning visitors kept old scripts.
- An expired sign-in asks the learner to sign in again, and the new save warnings follow the page's language.
- Save a new word set, set size change, reset or mistake priority in Darbības
  Vārdi as soon as it is made, not only after the next answer.
- Restore the blocked Bootstrap script on Rakstura īpašības — pāri (a mistyped
  integrity hash), and cache the Travel Tracker and trait pair modules that
  were missing for offline use.
- Put the Travel Tracker bus and route line on their cities. They were placed
  against the whole map panel while the map itself was drawn smaller inside it.
- Stop a sign-in from being lost when other tabs of the site are open. Those tabs
  read the new account before it had fully reached them, and the sign-in library
  then deleted the saved account list.
- Passive Voice Builder no longer preselects the right patient, tense and ending,
  which let Check score without any choice. An incomplete answer is not counted,
  and the hint appears after a first miss.
- Show the current round number on the Endings Builder prompt card, which
  previously always read round 1.
- Wait for the sign-in SDK to finish initialization before reconciling accounts
  when the browser focuses or restores a page.

### Added

- Sync English → Latvian Word Catcher: best score, best streak and answer
  totals. All 21 exercises now follow the account.
- Sync Pārvietošanās ar priedēkļiem: Match and Forge totals, best score, mode,
  difficulty, deck size and UI language. Each visit starts a fresh round.
- Sync Rakstura īpašības: mode, completed words, last result and the
  unfinished quiz round, shown in My Progress.
- Rakstura īpašības — pāri (paplašināta) now follows the account, separately from
  the standard page. It starts with empty progress; earlier shared browser
  results remain with the standard page's guest.
- Rakstura īpašības — pāri now follows the account: word statistics, study
  settings, the locked set and the unfinished board resume on another device.
  Earlier browser results stay with the guest.
- Travel Tracker now follows the account: score, streak, best score, answer
  totals and the next route resume on another device, with guest progress kept
  separate and shown on My Progress.
- Sync Kas ir manā mājā? XP, best streak, best round score and answer totals.
  Show the results in My Progress. Earlier browser results stay with the guest.
- Sync Kas jādara kam? XP, streak, answer totals and the unsolved tasks of the
  round. Show the results in My Progress. Earlier browser results stay with the
  guest.
- Sync Maini vai mainies XP, streak, answer totals and the unsolved sentences of
  the round. Show the results in My Progress. Earlier browser results stay with
  the guest.
- Sync Passive Voice Builder XP, streak, answer totals, mode and the current
  sentence. Show the results in My Progress. Earlier browser results stay with
  the guest.
- Sync Endings Builder practice strength, the strict setting, answer totals and
  the current prompt. Show accuracy and words practised in My Progress. Earlier
  browser practice stays with the guest.
- Sync Form Factory v2 best scores, streaks, answer totals and the last chosen
  deck. Show the results in My Progress, mark the last deck on the start screen
  and start fresh rounds when restoring across browsers.
- Sync original Form Factory results, choice or build mode, and the next
  unanswered form. Show lifetime results in My Progress and preserve older
  best results for guest play.
- Sync Conjugation Sprint best scores, streaks, answer totals, and pace and
  tense settings. Show the results in My Progress and start fresh sprints
  when restoring across browsers.
- Sync Nākt ar priedēkļiem completion, answer totals and the current task.
  Preserve sentence-builder drafts and show completed tasks in My Progress.
- Sync Līdzīgo formu treniņš task progress and lifetime answers. Restore the
  current task and its feedback, and show completed tasks in My Progress.
- Sync Sentence Surgery repairs, answer counts, topic and order under the
  shared login. Show repaired sentences in My Progress and resume unfinished
  repairs with earlier choices preserved.
- Sync Form Factory v3 mastery, XP, streaks, deck, and round checkpoints. Add
  its account summary to My Progress and preserve legacy progress for guests.
- Sync Darbības Vārdi V2 mastery, XP, streaks, preferences and round checkpoints
  under the shared account. Show V2 in My Progress and preserve legacy progress
  in the guest save.
- Add a My Progress dashboard with account summaries for Word Quest and
  Darbības Vārdi, guest history from this browser, and links to all exercises.
  Show unavailable progress separately and label local account copies.
- Sync original Darbības Vārdi account progress and resume partially matched
  boards across devices. Show accuracy, words practised, and vocabulary coverage,
  with separate guest history and device-local pronunciation preferences.
- Add shared per-account and guest progress storage with a sync service for
  offline edits, revisioned resets, retries and explicit conflict choices.
  Exercise integration follows in Steps 5 and 6.
- Add multi-exercise read/write API support for Word Quest and the original
  Darbības Vārdi, plus an authenticated progress summary endpoint scoped to the
  verified learner's partition. Summaries distinguish missing/unreadable records
  and exercises awaiting integration without exposing raw learning state.
- Generate an API-local package of shared progress contracts and vocabulary IDs,
  with source-parity CI checks and a standalone deployment-package test. Rebuild
  it with `npm run build:progress-api` after shared contract or word-data changes.
- Add shared navigation sign-in/out, account status and a My Progress entry page,
  with LV/EN/RU account labels. My Progress currently links to existing Word Quest
  results; other exercise tracking follows the documented checkpoints.
- Add a progress capability registry for all 21 exercises and pure versioned
  progress contracts for Word Quest and the original Darbības Vārdi matching
  exercise, with saved-state fixtures and validation/summary/restore tests. The
  contracts preserve Word Quest's wire shape and define matching-board resume;
  login, game storage, API access and deployment remain unchanged. See the
  [implementation checkpoints](docs/platform-progress-plan.md).

### Changed

- Move Word Quest to shared synchronization and site navigation sign-in and
  sign-out. Copy each owner's existing browser progress and pending edits on
  first use, retain the previous keys as a backup, and cache the shared modules
  for offline play.
- Extend the browser progress client to supported exercise IDs, bind returned
  snapshots/conflicts to the requested game and add owner-checked summary reads.
  Word Quest retains its wire format, validation and revision behavior. Share
  world node totals between gameplay and API summaries; service worker v32
  caches the new public progress modules. Exercise cloud wiring and dashboard
  summaries remain subsequent checkpoints; no deployment is included.
- Share the MSAL browser cache across tabs, reinitialize SDK cache state before
  verifying account changes and propagate logout to open account views. Word Quest
  cancels stale sync/battle work on shared logout and account changes. Callbacks
  return to validated published page paths; invalid destinations fall back to
  Home. Existing per-tab sessions may require sign-in again. The service worker
  caches the new public modules while authentication/API responses remain
  uncached. No Azure configuration or production deployment is included.
- Refresh the README and architecture guide for account/cloud features, API
  development, SDK staging and the three CI jobs. Reconcile main merge versus
  Azure deployment status and label superseded probe/migration instructions as
  historical. The documentation update does not deploy production.
- Finalize production deployment/acceptance evidence, environment record counts
  and recovery references after the owner completed live checks on 2026-10-18.
  This documentation update does not redeploy the application.

## 2026-10-16 — Email/password production release (`7726f78`)

Deployed through the manually approved Azure workflow on 2026-10-16. Owner
login/save/restores/logout/guest/reset/isolation and final placement acceptance
completed by 2026-10-18: production 2 records, Dev 1 (unchanged).

### Changed

- Word Quest uses hosted email/password sign-in, application-token cloud sync and
  server-derived External ID ownership, deployed and owner-accepted on Dev at
  `c806087` on 2026-10-14, followed by the accepted production release above. Guest and
  account progress have independent local namespaces; logout cancels stale work,
  renewal failures ask for sign-in, and conflicts require an explicit choice.
  The temporary probe APIs and legacy SWA principal authorization are retired.
- Reuse the exact registered sign-in callback as a minimal return page. Stage
  the pinned SDK through build:auth-client, precache Word Quest/public auth assets
  and keep callbacks/private APIs out of service-worker caches (v30).
- Word Quest's visual test hook now advances browser frames so UI animations and
  save timers settle before inspection. Live Dev game acceptance passes.
- Production release staging now includes the pinned authentication SDK bundle.
  Exact-SHA reusable CI and the existing production environment approval remain
  required; staging skips the SDK build for older recovery commits without it.
  The existing environment approval gate was retained for the production release.

### Fixed

- Word Quest sends the active account's provider-issued logout hint to skip the
  hosted sign-out account picker when available. App logout still clears every
  cached account. Enable the `login_hint` optional ID-token claim on each SPA
  registration and sign in again before live verification.
- Fresh Word Quest accounts receive explicit JSON `null` for missing cloud progress,
  avoiding an empty Azure Functions response that blocked initial cloud sync.
  Regression verification uses the installed Functions response serializer;
  Dev deployment and owner save/restore acceptance pass.
- API access tokens use a dedicated application header to avoid the managed
  Static Web Apps gateway overwriting Authorization. Full JWT checks remain
  enforced; the owner accepted the standalone token path on Free on 2026-10-14.
  Live Dev Word Quest save/restore and two-account isolation pass.
- Sign-in callbacks show safe error codes and a return path instead of reporting
  that authentication is disabled. Raw error details, accounts and tokens remain
  hidden; sign-in discovery trusts the configured named and GUID issuer hosts.

### Added

- Manual production Static Web Apps release workflow with an exact-SHA CI gate,
  a `production` environment approval gate and a guard against pre-authentication
  builds. The environment uses `@oerbey` as required reviewer and holds the
  dedicated production deployment token.
- Public application authentication configuration and a token-validated session
  endpoint returning only the server-derived owner key for local namespaces.
- Separate production customer SPA/API registrations, email/password flow,
  exact callback, logout hint claim and the three owner-approved delegated
  permissions. Public authentication settings are saved on existing Free
  production hosting with `progress_prod` retained. The application cutover and
  requested live production acceptance are complete.
- Reproducible pinned MSAL bundle/license staging for Dev deployment and local
  startup/browser checks. Customer tenant/apps/user flow and Dev settings were
  accepted through the standalone probe; Dev game integration is also accepted.

### Removed

- Retired the temporary Dev migration endpoint, token panel, accounts-container
  helper and migration-only tests. Dev issuance is disabled and its accounts
  setting removed; deployed on Dev at `7ebbff8` on 2026-10-11. Microsoft
  sign-in and normal cloud sync were retained in that retirement build.
  Both production and Dev now use email/password.

## Historical implementation notes — before email/password

These entries retain earlier rollout evidence. Current behavior and release
status are recorded in the dated release above and active authentication guides.

### Added

- Temporary old Dev migration bridge for authenticated Word Quest cloud
  snapshots, with a private 15-minute proof token, hashed operation storage,
  one-hour operation TTL and a deliberate copy-token handoff. Issuance defaults
  to disabled. Deployed to old Dev on 2026-10-07 at `6b8c377` and configured
  its accounts container. Enabled issuance on old Dev after owner-confirmed
  save/restore acceptance; live generation/copy and Cosmos metadata checks passed.
  Live two-account isolation remains deferred with owner authorization.

- Dev-only Azure integration diagnostic, run with `npm run verify:cloud:dev`.
  It checks API health and confirms anonymous progress access is blocked. It is
  read-only and targets the fixed dev deployment.
- API authentication, validation, revision-conflict handling, and handler tests.
- Authenticated Word Quest cloud restore, conflict choice, retry handling, and
  visible sync status.
- [Azure Cosmos DB integration status](docs/azure-cosmos-integration-status.md),
  documenting development history, verified portal settings, live verification,
  and remaining implementation work.
- This changelog and contributor guidance for recording future changes.

### Changed

- Word Quest now uses Microsoft Entra authentication through Azure Static Web
  Apps and derives progress ownership from the server-provided principal.
- New progress writes retain the server-provided identity provider and ownership
  schema version as private Cosmos metadata, preparing for a future canonical
  account migration without changing the current `/userId` partition strategy.
- Automatic Azure deployment remains dev-only and runs after the reusable
  quality, API, and E2E checks. Production deployment requires a separate manual
  workflow and environment approval; no production release has occurred.
- Azure API dependencies are pinned with a separate lockfile compatible with the
  configured Node 20 runtime.
- Root coverage now scopes discovery to the root test suite so API tests remain
  covered by their separate API CI job.
- Theme changes now synchronize `<html>` and `<body>`, allowing shared dark game
  palettes to activate consistently. Sentence Surgery contrast checks now use
  the real theme control, wait for computed theme tokens, and handle
  runner-dependent computed CSS color formats.

### Security

- Anonymous progress reads and writes are rejected; browser-supplied `userId`
  values are no longer accepted.
- Identity-provider metadata is derived only from the authenticated server
  principal and is not included in public progress API responses.

### Verification notes — 2026-09-06

- The pre-auth live dev create/read/update/read verification passed. It retained
  one isolated disposable record per run because the old API had no delete endpoint.
- The current dev verifier is read-only and does not create diagnostic records.
- The verifier accepts either API JSON or Azure Static Web Apps' platform HTML
  for an expected HTTP 401 authentication gate.
- The owner confirmed authenticated Dev sign-in, Word Quest cloud save, restore,
  conflict handling, offline retry, and cross-account isolation.
- On 2026-09-14 it reached dev health successfully, then stopped when the
  currently deployed pre-auth API returned HTTP 200 instead of the new
  unauthenticated-gate expectation of HTTP 401; no write request was made.
- Production health returned HTTP 200. Production database writes were not tested.
- All 152 Node tests passed; lint and formatting checks passed for the diagnostic
  files. These results apply to the Azure verification changes, not a new deployment.
- The deployed API returns an empty HTTP 200 body for missing records. The
  diagnostic accepts this only for the initial missing-record lookup.
- Profile-container settings still use singular names while Cosmos containers
  use plural names. The profile integration remains deferred; see the
  integration status document for the dev-only rollout state.
