import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Close what is open with Escape. A dialog or popover starts hearing keys a
 * moment after it is drawn, so on a slow machine (CI) a key pressed the
 * instant it appears is lost: nobody types that fast, but a test does.
 * Pressing again still fails if Escape ever stops closing it.
 *
 * `gone` is what must disappear: by default every dialog, which includes
 * Radix popovers (they are role="dialog" too). Pass something narrower when
 * Escape should close one thing inside another, such as the link box inside
 * the task form.
 */
export async function closeDialogWithEscape(page: Page, gone: Locator = page.getByRole("dialog")) {
  await expect(async () => {
    await page.keyboard.press("Escape");
    await expect(gone).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
}

/**
 * Click outside a Radix dialog until it closes. Radix starts listening for
 * outside presses one tick after the dialog mounts (setTimeout 0), so a
 * click fired the instant it becomes visible can land before the listener
 * exists and be ignored — which a slow CI runner hit. Retrying still fails
 * if outside clicks stop dismissing; it just can't lose that race.
 */
export async function dismissByClickingOutside(page: Page, dialogText: string) {
  const dialog = page.getByText(dialogText);
  await expect(async () => {
    await page.mouse.click(10, 10);
    await expect(dialog).toHaveCount(0, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
}
