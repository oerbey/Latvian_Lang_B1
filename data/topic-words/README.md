# Topic words

`confirmed.json` holds 237 everyday words by topic: home, health, transport, services and money, work and education, family and people, nature and weather, free time and culture, state and society, communication and media, the most common words, and adjectives. Each word has its forms, an English and a Russian translation, and the sources that confirm them. Nobody should add a word here by hand.

`verbs.json` holds 13 verbs that passed the same checks, with three tenses each. The build adds them to the end of `data/words.json`, which all verb exercises read. The older verbs there are not in this file.

`sentences.json` holds one example sentence for each word, then for each verb, with the word in brackets. `cards.json` is built from these files and gives Vārdu kartītes the main forms and the sentence.

The word pairs of `week1.html`, Word Catcher, Vārdu kartītes and Galotņu veidotājs use the words. Ledus iet! takes the forms of its nouns from here when a sentence uses a topic word. `data/words.json` stays a list of verbs.

## Which words come next

The 100 words added in January 2027 were chosen by how common they are, from the 500 most common dictionary forms in [LVK2022](https://korpuss.lv/en/id/LVK2022), a balanced collection of 101 million words. Names, numerals, pronouns, adverbs and linking words have no table of forms here and were left out. Three fifths of that collection is journalism, so the words were also counted in Latvian film subtitles (`github.com/hermitdave/FrequencyWords`, 2018), and the words with the best sum of both places were taken. Some very common words still wait, because no open table links them to a Russian word: pašvaldība, pasākums, finanses, kabinets, ēka, informēt and others. “Padome” and “sezona” wait because another word here has the same translation.

The University of Latvia also publishes a [list of the 25,000 most common dictionary forms](http://hdl.handle.net/20.500.12574/148) from 18 collections (CC BY-SA 4.0), which would suit the next batch.

## Adding words

1. **Choose.** Write only the topic, the word and one or two translations in a file outside the repository:

   ```json
   [{ "group": "home", "lv": "apkure", "en": "heating", "ru": "отопление" }]
   ```

   A verb has the group `verbs` and its translation starts with “to”. A verb of the 1st conjugation also needs `second`, its “tu” form in the present, such as `"second": "saproti"`.

2. **Check.** `check-words.mjs` refuses a word unless every check passes. Tēzaurs has to list it with a declension. The forms are built from that declension or conjugation and compared with a second source; a plural that Wiktionary does not give is left out. Wiktionary, the wordnet or the word’s page on tezaurs.lv has to give the same English. A table has to link the Latvian and Russian words, and the entry of the Russian word has to lead back to the same English.

   ```bash
   node scripts/topic-words/check-words.mjs --sources <folder> --spelling <folder> --in candidates.json --out result.json
   ```

3. **Read the meanings.** The check cannot see a wrong sense: “atslēga” is a key and a lock. Compare each line with its definitions. No two words may share a translation, or a pair would have two answers; a test guards that.
4. **Write a sentence.** Add one to `sentences.json`, in the order of `confirmed.json`, with English and Russian translations. Put a confirmed form of the word in brackets: `Govis ganās [pļavā].` A test checks the form; the rest of the sentence needs a reader.
5. **Add and build.** Append the entries under `confirmed` in the result to `confirmed.json`, or to `verbs.json` without their `second`. Then run `npm run build:topic-words`, `npm run build:words:chunks` after new verbs, `npm run build:offline`, `npm run build:progress-api` and `npm run format`. Raise `CACHE_VERSION` in `sw.js`. A new topic also needs a line in `src/lib/topic-words.js`, in the select of `week1.html`, under `topics` in the three locale files and in the file list of `sw.js`.

`npm run validate:data` runs on every pull request and needs no dictionaries. It stops a topic word that was never confirmed or no longer matches its confirmed entry.

## Sources

`--sources` is a folder with these copies, under these names:

| Folder                           | Source                                                        | Licence                       |
| -------------------------------- | ------------------------------------------------------------- | ----------------------------- |
| `gh_Tezaurs`                     | `github.com/LUMII-AILab/Tezaurs`                              | CC BY-SA 4.0                  |
| `gh_Wiktionary-Dictionaries`     | `github.com/Vuizur/Wiktionary-Dictionaries`, Latvian, Russian | CC BY-SA 3.0 and GFDL         |
| `gh_east-central-european-dicts` | `github.com/mcyph/east-central-european-dicts`, `*_th` files  | CC BY-SA 3.0 (Wiktionary)     |
| `ru7`                            | `en-ru-enwiktionary_th.7z` of the same repository, unpacked   | CC BY-SA 3.0 (Wiktionary)     |
| `gh_omw-data`                    | `github.com/omwn/omw-data`, `wns/wikt` and `wns/eng`          | CC BY-SA 3.0; WordNet licence |

`--spelling` is the npm package `dictionary-lv` (LGPL 2.1). It only checks; nothing of it is copied. An optional `tezaurs-pages.json` beside the candidates holds what was read on tezaurs.lv: `{ "dome": { "forms": ["dome domes domei domi domē", "…"], "english": "council" } }`.

Wiktionary, its translation tables and the wordnet share content, so they are not independent of each other. No native speaker has read the words or their sentences yet. The sentences were written for this app, not taken from a source.

## Licence

The word data in this folder, and the files built from it, come from Tēzaurs.lv (AiLab, University of Latvia), Wiktionary, Open Multilingual Wordnet and Princeton WordNet. They were selected and combined for this app and are shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The footer of every page gives the credit. The counts that helped to choose words come from LVK2022 (AiLab, University of Latvia) and FrequencyWords (Hermit Dave, from OpenSubtitles, CC BY-SA 4.0); none of them is copied here.
