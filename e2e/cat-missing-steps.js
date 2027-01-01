/** Steps shared by the specs that play Kaķis pazudis. */

export const read = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));

/** Mark both claims of the message, and check them. */
export async function mark(page, answers) {
  for (const [index, answer] of answers.entries())
    await page
      .locator(`#cm-claims .cm-claim >> nth=${index}`)
      .locator(`[data-answer="${answer}"]`)
      .click();
  await page.locator('#cm-check').click();
}

export async function markRight(page) {
  await mark(page, (await read(page)).answers);
  await page.locator('#cm-next').click();
}

/** Two wrong marks. */
export async function markWrong(page) {
  const { answers } = await read(page);
  await mark(
    page,
    answers.map((answer) => (answer === 'none' ? 'true' : 'none')),
  );
  await page.locator('#cm-next').click();
}

export async function findCat(page) {
  await page.locator(`[data-place="${(await read(page)).cat}"]`).click();
  await page.locator('#cm-next').click();
}
