# Maini vai mainies? — Game Spec (v1)

## TL;DR

A B-level mini-game to master **reflexive vs. non‑reflexive** Latvian verbs (e.g., **mainīt**/_change something_ vs **mainīties**/_change oneself_). Players choose the correct form in short real‑life scenarios; an avatar reacts to illustrate the meaning.

## Goals

- Distinguish pairs like **mainīt** (transitive: _ko?_ + Acc.) vs **mainīties** (intransitive: _kas?_ + Nom.).
- Extend with high‑frequency pairs: **mācīt/mācīties**, **satikt/satikties**, **iepazīt/iepazīties**, **interesēt/interesēties**, **saukt/saukties**, **sarunāt/sarunāties**.
- Reinforce case governance: _ko?_ (Acc.), _ar ko?_, _par ko?_ cues appear in items.

## Game loop

1. Show a one‑sentence scenario with a gap and two big buttons (non‑reflexive vs reflexive).
2. On correct answer: short feedback + avatar change; on error: the reason for the form, in the language of the site (`why`).
3. Score, streak, level unlocks. Keyboard accessible (Tab/Enter), ARIA live feedback.

## Files & structure

```
/maini-vai-mainies.html
/src/games/maini-vai-mainies/index.js
/src/games/maini-vai-mainies/styles.css
/data/maini-vai-mainies/items.json       <-- this file
/i18n/maini-vai-mainies.lv.json
/i18n/maini-vai-mainies.en.json
/assets/img/maini-vai-mainies/avatars/   <-- simple SVG avatars
```

LocalStorage key: `llb1:maini-vai-mainies:progress`

## Data model (`items.json`)

Each item:

```json
{
  "id": "m1",
  "sentence": "Anna ____ darbu.",
  "choices": ["maina", "mainās"],
  "answer": "maina",
  "hint": "mainīt ko? + akuzatīvs (darbu).",
  "why": { "rule": "object", "cue": "darbu" }
}
```

## Scoring

+5 first‑try correct, −2 per retry (min 1). Streak bonus +10 every 5 correct.

## Accessibility

- Buttons reachable via Tab; Enter/Space activates.
- Live region for feedback text.
- ARIA labels for choices.

## Authoring notes

- Keep `choices[0]` = non‑reflexive, `choices[1]` = reflexive for consistency.
- Use clear case cues: **ko?**, **kas?**, **ar ko?**, **par ko?** in `hint`.
- Group items with a `tags` array if you later want adaptive review.

_Package generated: 2025-11-02_
