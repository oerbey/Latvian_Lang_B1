# Latvian voice

`texts.json` lists every Latvian text that the exercises can say. Each one has a recording in `assets/voice/`, named by `src/lib/voice-file.js` from the text itself, so the page needs no table of files. `src/lib/voice.js` plays them.

## Adding recordings

1. Change the words, sentences or messages in `data/` as usual. A new source of texts also needs a line in `scripts/voice/texts.mjs`.
2. Run `npm run build:voice`. It writes `texts.json` and deletes recordings that no text uses any more.
3. Commit and push to a feature branch. The workflow **Record voice** records only what has no file yet and adds the files to the same branch. It does not run on `dev` or `main`.
   To record a text again, for example after a change in `scripts/voice/record.py`, delete its file in the same push and raise `VOICE_CACHE_NAME` in `sw.js`.
4. Raise the cache version in `sw.js` and start the CI workflow for the branch, because a commit made by a workflow does not start it.

`npm run validate:data` stops a text without a recording and a recording without a text.

## The voice

The voice is [Aivars](https://huggingface.co/RaivisDejus/Piper-lv_LV-Aivars-medium), a Latvian voice for Piper by Raivis Dejus, shared under CC0 1.0. It was built from audio books of the Latvian Library for the Blind, used with its permission, and the readers' own voices were replaced. Onur chose it on 2027-01-01. Piper itself (GPL 3) runs only in the workflow and is no part of the app.

## What the voice cannot know

Latvian spelling does not show whether an “e” is broad or narrow, or whether an “o” is a diphthong. Piper decides by rules, and no native speaker has checked the recordings yet. Present and past forms of verbs such as “nest”, where only the sound of the “e” tells two forms apart, are therefore left out; `hasUnclearE` in `scripts/voice/texts.mjs` says which.

Write numbers and letters that are read out in words, or add them to `SPELLED` in the same script.
