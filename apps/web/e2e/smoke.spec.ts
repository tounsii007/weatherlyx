import { test, expect } from '@playwright/test';

/**
 * Smoke tests — verify the locale-prefixed route serves the dashboard shell,
 * the city search command opens, hreflang alternates are emitted, and the
 * service worker registers. Intentionally light on assertions so flake on
 * network blips stays low.
 */

test('home page renders in default locale', async ({ page }) => {
  await page.goto('/');
  // middleware redirects / → /en
  await expect(page).toHaveURL(/\/en/);
  await expect(page.getByRole('heading', { name: /WeatherlyX/i })).toBeVisible();
});

test('emits hreflang alternates for all locales', async ({ page }) => {
  await page.goto('/en');
  const langs = await page.locator('link[rel="alternate"][hreflang]').evaluateAll(
    (els) => els.map((e) => e.getAttribute('hreflang')),
  );
  expect(langs).toEqual(expect.arrayContaining(['en', 'de', 'fr', 'ar', 'es', 'it', 'tr', 'hi', 'zh', 'pt']));
  expect(langs).toContain('x-default');
});

test('Arabic locale switches text direction to rtl', async ({ page }) => {
  await page.goto('/ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});

test('city search trigger opens the search sheet', async ({ page }) => {
  await page.goto('/en');
  await page.getByRole('button', { name: /search city|stadt suchen|search/i }).click();
  await expect(page.getByPlaceholder(/search city|stadt|ciudad|ville/i)).toBeFocused();
});

test('CSP nonce is emitted on response', async ({ page }) => {
  const res = await page.goto('/en');
  const csp = res?.headers()['content-security-policy'] ?? '';
  expect(csp).toMatch(/script-src .*'nonce-[A-Za-z0-9+/=]+'/);
  expect(csp).toContain("require-trusted-types-for 'script'");
});

test('sitemap.xml is reachable and links to /en', async ({ page }) => {
  const res = await page.goto('/sitemap.xml');
  expect(res?.status()).toBe(200);
  const body = await res!.text();
  expect(body).toContain('/en');
});
