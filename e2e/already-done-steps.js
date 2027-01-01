/** Steps shared by the specs that play Jau izdarīts! */

export const read = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));

/** Pick one form for each gap, by the rule it follows. */
export async function choose(page, kinds) {
  for (const kind of kinds) await page.locator(`#ad-groups [data-kind="${kind}"]`).click();
}

/** Answer the sentence and go on to the next one. */
export async function answerRight(page) {
  await choose(page, (await read(page)).answer);
  await page.locator('#ad-check').click();
  await page.locator('#ad-next').click();
}

/** Check a command with a wrong form. */
export async function answerWrong(page) {
  const [answer] = (await read(page)).answer;
  await page.locator(`#ad-groups button:enabled:not([data-kind="${answer}"])`).first().click();
  await page.locator('#ad-check').click();
}
