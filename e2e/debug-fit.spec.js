import { test } from '@playwright/test';
import { build, read } from './phone-call-steps.js';

const measure = () => {
  const box = (s) => document.querySelector(s)?.getBoundingClientRect();
  return {
    y: Math.round(scrollY), max: document.documentElement.scrollHeight - innerHeight, ih: innerHeight,
    header: Math.round(box('nav')?.bottom ?? -1), q: Math.round(document.querySelector('#pc-prompt').parentElement.getBoundingClientRect().top),
    tiles: Math.round(box('#pc-tiles').bottom), line: Math.round(box('#pc-line').height), th: Math.round(box('#pc-tiles').height),
    root: Math.round(box('#pc-root').top + scrollY), ad: Math.round(box('.pc-ad').height),
    hdr: Math.round(box('.ex-header').height), hud: Math.round(box('.ex-hud').height), sync: Math.round(box('#pc-sync-status').height),
    fonts: document.fonts.status, loaded: [...document.fonts].filter((f) => f.status === 'loaded').length,
  };
};

for (const mode of ['normal', 'slow', 'none'])
  for (let run = 0; run < 12; run += 1)
    test(`${mode} ${run}`, async ({ page }) => {
      test.setTimeout(60000);
      if (mode !== 'normal')
        await page.route('https://fonts.gstatic.com/**', async (route) => {
          if (mode === 'none') return route.abort();
          await new Promise((r) => setTimeout(r, 1500));
          return route.continue();
        });
      for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
        await page.setViewportSize(size);
        await page.goto('/phone-call.html');
        await page.locator('[data-level="exam"]').click();
        for (let n = 0; n < 4; n += 1) {
          const now = await page.evaluate(measure);
          await page.waitForTimeout(n ? 100 : 2500);
          const later = await page.evaluate(measure);
          const { question, answer } = await read(page);
          const bad = later.tiles > later.ih ? 'BAD' : 'ok';
          console.log(`FIT ${bad} ${mode} ${size.height} n${n} ${question} now=${JSON.stringify(now)} later=${JSON.stringify(later)}`);
          await build(page, answer);
          await page.locator('#pc-ask').click();
          await page.locator('#pc-next').click();
        }
      }
    });
