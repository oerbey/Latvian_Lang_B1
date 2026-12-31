/** Steps shared by the specs that play Zvans par sludinājumu. */

export const read = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));

const tile = (page, word) =>
  page.locator('#pc-tiles button:enabled').getByText(word, { exact: true }).first();

/** Put these words on the line, in this order. */
export async function build(page, words) {
  for (const word of words) await tile(page, word).click();
}

/** Ask the right question and go on to the next one. */
export async function askRight(page) {
  await build(page, (await read(page)).answer);
  await page.locator('#pc-ask').click();
  await page.locator('#pc-next').click();
}

/** Ask with a wrong tile in place of the first word. */
export async function askWrong(page) {
  const { answer } = await read(page);
  await page.locator('#pc-tiles [data-trap="true"]:enabled').first().click();
  await build(page, answer.slice(1));
  await page.locator('#pc-ask').click();
}
