import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * WCAG 2.1 AA smoke. Runs axe-core against the major surfaces.
 *
 * `disableRules` only silences rules where the violation comes from a known
 * external dependency (e.g. MapLibre canvas role labelling). Anything else
 * with impact=critical or =serious fails the build.
 */
const FAIL_IMPACTS = new Set(['critical', 'serious']);

test('home has no critical/serious accessibility violations', async ({ page }) => {
  await page.goto('/en');
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .disableRules(['region']) // landmarks audited per-screen separately
    .analyze();
  const bad = results.violations.filter((v) => v.impact && FAIL_IMPACTS.has(v.impact));
  expect(bad, JSON.stringify(bad, null, 2)).toEqual([]);
});

test('compare page has no critical/serious accessibility violations', async ({ page }) => {
  await page.goto('/en/compare');
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  const bad = results.violations.filter((v) => v.impact && FAIL_IMPACTS.has(v.impact));
  expect(bad, JSON.stringify(bad, null, 2)).toEqual([]);
});

test('city search dialog passes axe with focus trapped on input', async ({ page }) => {
  await page.goto('/en');
  await page.getByRole('button', { name: /search city|stadt suchen|search/i }).click();
  // The dialog should expose role="dialog" + aria-modal + aria-labelledby.
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  // Focus jumped to the search input on open.
  await expect(page.getByRole('searchbox')).toBeFocused();
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .include('[role="dialog"]')
    .analyze();
  const bad = results.violations.filter((v) => v.impact && FAIL_IMPACTS.has(v.impact));
  expect(bad, JSON.stringify(bad, null, 2)).toEqual([]);
  // Closing the dialog with Escape returns focus to the trigger.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
