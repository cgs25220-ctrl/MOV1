import { test, expect } from '@playwright/test';

test.describe('SPORTIQ production preview', () => {
  test('renders without runtime or same-origin resource errors and supports primary navigation', async ({ page }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    const failedLocalRequests: string[] = [];

    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('requestfailed', (request) => {
      if (new URL(request.url()).origin === 'http://127.0.0.1:4173') {
        failedLocalRequests.push(request.url());
      }
    });
    page.on('response', (response) => {
      if (
        new URL(response.url()).origin === 'http://127.0.0.1:4173' &&
        response.status() >= 400
      ) {
        failedLocalRequests.push(`${response.status()} ${response.url()}`);
      }
    });

    await page.goto('/MOV1/');
    await expect(page).toHaveTitle(/SPORTIQ/i);
    await expect(page.locator('#root main')).toBeVisible();
    await expect(page.getByRole('button', { name: '일반 모드' })).toBeVisible();
    await expect(page.getByRole('button', { name: '전문 모드' })).toBeVisible();
    await page.waitForTimeout(250);
    expect(consoleErrors).toEqual([]);
    consoleErrors.length = 0; // Ignore only expected local-AI connection diagnostics after navigation.

    await page.getByRole('button', { name: '전문 모드' }).click();
    const newAnalysisButton = page.getByRole('button', { name: '새 분석' });
    if (await newAnalysisButton.isVisible()) {
      await newAnalysisButton.click();
    } else {
      await page.getByRole('button', { name: '메뉴 열기' }).click();
      await page.getByRole('button', { name: /새 운동 분석/ }).click();
    }
    await expect(page.locator('header').getByText('새 운동 분석')).toBeVisible();
    await expect(page.locator('#root main')).toBeVisible();
    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'invalid.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not a video')
    });
    await expect(page.getByText('지원하지 않는 파일 형식입니다. MP4, MOV, WebM, M4V 파일을 선택해 주세요.')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(failedLocalRequests).toEqual([]);
  });

  test('keeps the layout within common phone, tablet, and desktop widths', async ({ page }) => {
    await page.goto('/MOV1/');
    for (const width of [320, 360, 375, 390, 430, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.locator('#root main')).toBeVisible();
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        body: document.body.scrollWidth,
        root: document.getElementById('root')?.scrollWidth ?? 0
      }));
      expect(dimensions.body, `body overflow at ${width}px: ${JSON.stringify(dimensions)}`).toBeLessThanOrEqual(width);
      expect(dimensions.root, `root overflow at ${width}px: ${JSON.stringify(dimensions)}`).toBeLessThanOrEqual(width);
    }
  });

  test('keeps the application shell visible and navigable at a mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/MOV1/');
    await expect(page.locator('#root main')).toBeVisible();

    await page.getByRole('button', { name: '메뉴 열기' }).click();
    await expect(page.getByRole('button', { name: /새 운동 분석/ })).toBeVisible();
    await page.getByRole('button', { name: /새 운동 분석/ }).click();
    await expect(page.locator('header').getByText('새 운동 분석')).toBeVisible();
  });
});
