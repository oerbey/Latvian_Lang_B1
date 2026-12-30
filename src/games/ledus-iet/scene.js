/**
 * Ledus iet! — the river as a picture: ice floes, the cat's jumps and the way to the far bank.
 *
 * Every step first puts the scene into its final state and then plays the way there. A step can
 * therefore be cut short at any moment (`finish`), and with reduced motion it simply is not played.
 */
const SVG = 'http://www.w3.org/2000/svg';
const SHAPES = 3;
/** The cat stands this far down on a floe, so the word in front of it stays readable. */
const FOOTING = 0.33;
const HOP = 620;
/** The moment within a hop when the paws touch down. */
const TOUCHDOWN = 0.82;
const ADVANCE = 700;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function play(element, frames, options) {
  if (reducedMotion.matches) return;
  element.animate(frames, { easing: 'linear', ...options });
}

const shift = (x, y) => `translate(${Math.round(x)}px, ${Math.round(y)}px)`;

/** Where an element rests in the river, whatever moves it at the moment. */
const boxOf = ({ offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height }) => ({
  x,
  y,
  width,
  height,
});

function drawShape(id) {
  const svg = document.createElementNS(SVG, 'svg');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#${id}`);
  svg.append(use);
  return svg;
}

/** The ice of a floe with its word. It sways inside its button, which itself stays in place. */
export function drawIce(word, shape, key = '') {
  const ice = document.createElement('span');
  const label = document.createElement('span');
  ice.className = 'li-ice';
  ice.dataset.key = key;
  ice.dataset.shape = String(shape);
  label.className = 'li-word';
  label.textContent = word;
  ice.append(drawShape(`li-ice-${(shape % SHAPES) + 1}`), label);
  return ice;
}

/* ---------- Frames of a hop ---------- */

const walk = (from, to) => [
  { transform: from, offset: 0 },
  { transform: from, offset: 0.18 },
  { transform: to, offset: TOUCHDOWN },
  { transform: to, offset: 1 },
];

const arc = (height) => [
  { transform: 'none', offset: 0, easing: 'ease-out' },
  { transform: 'scale(1.1, 0.8)', offset: 0.18, easing: 'cubic-bezier(0.2, 0.6, 0.5, 1)' },
  {
    transform: `translateY(${-height}px) scale(0.96, 1.05)`,
    offset: 0.5,
    easing: 'cubic-bezier(0.5, 0, 0.8, 0.4)',
  },
  { transform: 'scale(1.12, 0.8)', offset: TOUCHDOWN, easing: 'ease-out' },
  { transform: 'none', offset: 1 },
];

/** Shows one of the two drawings of the cat only while it is in the air. */
const whileFlying = (inAir) =>
  [
    [0, !inAir],
    [0.18, inAir],
    [TOUCHDOWN, !inAir],
    [1, !inAir],
  ].map(([offset, visible]) => ({
    opacity: visible ? 1 : 0,
    offset: Number(offset),
    easing: 'steps(1, end)',
  }));

const shadowFrames = [
  { transform: 'none', opacity: 1, offset: 0 },
  { transform: 'none', opacity: 1, offset: 0.18 },
  { transform: 'scale(0.55)', opacity: 0.45, offset: 0.5 },
  { transform: 'none', opacity: 1, offset: TOUCHDOWN },
];

/** Plays two sets of frames one after the other. */
const inTurn = (first, second) => [
  ...first.map((frame) => ({ ...frame, offset: frame.offset / 2 })),
  ...second.map((frame) => ({ ...frame, offset: 0.5 + frame.offset / 2 })),
];

/**
 * @param {Record<'river' | 'waves' | 'floes' | 'near' | 'stand' | 'walker' | 'hop' | 'cat' | 'wake' | 'spray' | 'far', any>} parts
 */
export function createScene(parts) {
  const { river, waves, floes, near, stand, walker, hop, cat, wake, spray, far } = parts;
  const [sitting, leaping] = cat.querySelectorAll('.li-pose');
  const shadow = walker.querySelector('.li-shadow');
  let drift = 0;

  /** End everything that is still being played; the current itself flows on. */
  function finish() {
    for (const animation of river.getAnimations?.({ subtree: true }) ?? [])
      if (Number.isFinite(animation.effect.getComputedTiming().endTime)) animation.finish();
    wake.replaceChildren();
    spray.replaceChildren();
  }

  const setMood = (mood) => {
    cat.dataset.mood = mood;
  };

  function faceTowards(x) {
    if (Math.abs(x) > 4) walker.style.setProperty('--li-face', x < 0 ? '-1' : '1');
  }

  /** The way for the cat's paws from where it rests to a point in the river. */
  function wayTo(x, y) {
    const cell = boxOf(walker);
    return { x: x - cell.x - cell.width / 2, y: y - cell.y - cell.height };
  }

  const footingOn = ({ x, y, width, height }) => wayTo(x + width / 2, y + height * FOOTING);

  /** There and, if the ice does not hold, back again. */
  function leap(from, to, { back = false, delay = 0 } = {}) {
    const [a, b] = [shift(from.x, from.y), shift(to.x, to.y)];
    const height = 34 + Math.hypot(to.x - from.x, to.y - from.y) * 0.22;
    const twice = (frames) => (back ? inTurn(frames, frames) : frames);
    const options = { duration: back ? HOP * 2 : HOP, delay, fill: 'backwards' };
    play(walker, back ? inTurn(walk(a, b), walk(b, a)) : walk(a, b), options);
    play(hop, twice(arc(height)), options);
    play(shadow, twice(shadowFrames), options);
    play(sitting, twice(whileFlying(false)), options);
    play(leaping, twice(whileFlying(true)), options);
  }

  function splash(x, y, delay, kind = 'drop', count = 9) {
    if (reducedMotion.matches) return;
    for (let index = 0; index < count; index += 1) {
      const drop = document.createElement('i');
      const angle = Math.PI * (0.12 + (0.76 * index) / (count - 1));
      const force = 30 + ((index * 17) % 22);
      drop.className = `li-${kind}`;
      drop.style.left = `${x}px`;
      drop.style.top = `${y}px`;
      spray.append(drop);
      const [dx, dy] = [-Math.cos(angle) * force, -Math.sin(angle) * force];
      const animation = drop.animate(
        [
          { transform: 'scale(0.4)', opacity: 0 },
          { transform: shift(dx * 0.6, dy), opacity: 1, offset: 0.4, easing: 'ease-in' },
          { transform: shift(dx, kind === 'drop' ? 14 : dy * 0.7), opacity: 0 },
        ],
        { duration: 620, delay, easing: 'ease-out', fill: 'both' },
      );
      animation.finished.then(
        () => drop.remove(),
        () => {},
      );
    }
  }

  return {
    finish,

    /** A new crossing: the river's own far bank, and the cat on the near one. */
    begin(name) {
      finish();
      river.dataset.scene = name;
      river.dataset.end = '';
      walker.style.setProperty('--li-face', '1');
    },

    /** How much of the river is behind the cat, from 0 to 1. */
    setCrossed(ratio) {
      far.style.setProperty('--li-crossed', String(ratio));
    },

    /** Put the cat on the near bank, or on the floe it has landed on. */
    settleCat({ column, word, shape }) {
      setMood('');
      walker.style.transform = '';
      stand.style.opacity = '';
      near.style.setProperty('--li-column', String(column + 1));
      stand.classList.toggle('li-stand--bank', !word);
      stand.replaceChildren(word ? drawIce(word, shape) : drawShape('li-near-bank'));
      near.classList.add('is-afloat');
    },

    /** Take what the next picture has to continue from, before the page draws it. */
    leaveBehind() {
      finish();
      const landed = floes.querySelector('.is-correct');
      const ghosts = [...floes.querySelectorAll('.li-floe:not(.is-correct)')].map((floe) => ({
        box: boxOf(floe),
        nodes: [floe.querySelector('.li-ice')],
        className: `${floe.className} li-ghost`,
      }));
      if (stand.classList.contains('li-stand--bank'))
        ghosts.push({
          box: boxOf(stand),
          nodes: [...stand.children],
          className: `${stand.className} li-ghost`,
        });
      return landed ? { box: boxOf(landed), ghosts } : null;
    },

    /** The view follows the cat: its floe comes down to the near row and the water with it. */
    follow(left) {
      if (!left || reducedMotion.matches) return;
      const to = boxOf(stand);
      const [x, y] = [left.box.x - to.x, left.box.y - to.y];
      const options = { duration: ADVANCE, easing: 'cubic-bezier(0.45, 0, 0.3, 1)' };
      for (const part of [stand, walker])
        play(part, [{ transform: shift(x, y) }, { transform: 'none' }], options);
      const before = drift;
      drift = (drift - y) % 120;
      play(waves, [{ top: `${before - 120}px` }, { top: `${before - y - 120}px` }], options);
      waves.style.top = `${drift - 120}px`;
      for (const { box, nodes, className } of left.ghosts) {
        const ghost = document.createElement('span');
        const isBank = className.includes('li-stand--bank');
        ghost.className = className;
        ghost.style.cssText = `left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px`;
        ghost.append(...nodes);
        wake.append(ghost);
        const away = isBank ? shift(0, -y) : shift(box.width * 1.4, -y);
        ghost
          .animate([{ transform: 'none' }, { transform: away, opacity: isBank ? 1 : 0 }], {
            ...options,
            fill: 'forwards',
          })
          .finished.then(
            () => ghost.remove(),
            () => {},
          );
      }
    },

    /** The right floe: the cat lands and the current takes the floe it has left. */
    land(floe) {
      finish();
      near.classList.remove('is-afloat');
      const box = boxOf(floe);
      const to = footingOn(box);
      faceTowards(to.x);
      setMood('happy');
      walker.style.transform = shift(to.x, to.y);
      leap({ x: 0, y: 0 }, to);
      splash(box.x + box.width / 2, box.y + box.height * 0.8, HOP * TOUCHDOWN, 'drop', 5);
      if (stand.classList.contains('li-stand--bank')) return;
      stand.style.opacity = '0';
      play(stand, [{ opacity: 1 }, { transform: shift(70, 14), opacity: 0 }], {
        duration: 900,
        delay: HOP * 0.2,
        easing: 'ease-in',
        fill: 'backwards',
      });
    },

    /** A wrong floe breaks under the cat, which jumps back; the third one leaves it wet. */
    crack(floe, isLast) {
      finish();
      const ice = floe.querySelector('.li-ice');
      const half = ice.querySelector('svg');
      half.classList.add('li-half');
      half.after(half.cloneNode(true));
      ice.classList.add('is-cracked');
      const box = boxOf(floe);
      const to = footingOn(box);
      faceTowards(to.x);
      setMood(isLast ? 'wet' : 'scared');
      leap({ x: 0, y: 0 }, to, { back: true });
      splash(box.x + box.width / 2, box.y + box.height * 0.6, HOP * TOUCHDOWN);
    },

    /**
     * The end of a crossing: a last jump to the far bank, or the current carries the cat away.
     * @returns {number} how long it takes in milliseconds
     */
    end(isAcross) {
      finish();
      river.dataset.end = isAcross ? 'across' : 'wet';
      if (reducedMotion.matches) return 0;
      if (!isAcross) {
        const options = { duration: 1300, easing: 'ease-in', fill: 'forwards' };
        const away = shift(river.offsetWidth, 6);
        for (const part of [stand, walker])
          play(part, [{ transform: 'none' }, { transform: `${away} rotate(3deg)` }], options);
        return 1200;
      }
      const from = footingOn(boxOf(floes.querySelector('.is-correct')));
      const { top } = river.getBoundingClientRect();
      const shore = far.getBoundingClientRect().bottom - top - 12;
      const to = wayTo(river.offsetWidth / 2, shore);
      faceTowards(to.x - from.x);
      walker.style.transform = shift(to.x, to.y);
      leap(from, to);
      splash(river.offsetWidth / 2, shore - 20, HOP, 'spark', 11);
      play(
        hop,
        [
          { transform: 'none' },
          { transform: 'translateY(-14px) rotate(-4deg)' },
          { transform: 'none' },
        ],
        { duration: 340, delay: HOP + 60, iterations: 2, easing: 'ease-in-out' },
      );
      return HOP + 1000;
    },

    /** A still of how the crossing ended, for the summary. */
    drawPostcard(postcard, isAcross) {
      const copies = [far, ...(isAcross ? [] : [stand]), walker].map((part) => {
        const copy = part.cloneNode(true);
        for (const node of [copy, ...copy.querySelectorAll('[id]')]) node.removeAttribute('id');
        copy.style.transform = '';
        copy.style.opacity = '';
        return copy;
      });
      postcard.dataset.scene = river.dataset.scene;
      postcard.dataset.end = river.dataset.end;
      postcard.replaceChildren(...copies);
    },
  };
}
