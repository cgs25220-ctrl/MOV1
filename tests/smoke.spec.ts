import { test, expect } from '@playwright/test';

test.describe('SPORTIQ production preview', () => {
  test('renders the application shell without browser errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto('/MOV1/');
    await expect(page).toHaveTitle(/SPORTIQ/i);
    await expect(page.locator('#root main')).toBeVisible();
    await expect(page.locator('#root').locator(':scope > *')).toHaveCount(1);

    expect(pageErrors).toEqual([]);
  });

  test('keeps the application shell visible at a mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/MOV1/');
    await expect(page.locator('#root main')).toBeVisible();
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390);
  });
});
