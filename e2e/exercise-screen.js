/** Steps shared by specs for exercises that use the `ex-` screen layout. */

export async function openPanel(page) {
  await page.locator('.ex-open').click();
}

export async function closePanel(page) {
  await page.locator('.ex-panel__footer .ex-next').click();
}

/** Run `change` with the settings panel open, as a learner would. */
export async function inPanel(page, change) {
  await openPanel(page);
  await change();
  await closePanel(page);
}
