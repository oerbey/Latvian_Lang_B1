/** Steps shared by specs for exercises that use the `ex-` screen layout. */

export async function openPanel(page) {
  await page.locator('.ex-header .ex-open:visible').click();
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

/**
 * Press a start button without the mouse. While a page is still settling, Playwright retries a
 * click by scrolling the page, which would spoil a check of what is on screen.
 */
export async function pressStart(page, selector) {
  await page.locator(selector).press('Enter');
}
