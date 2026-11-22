import { expect, test } from '@playwright/test';
import { seedWorkItem, gotoDetail } from './helpers';

// Runs only under the chromium-960 project (see playwright.config.ts): a narrow
// half-width window is usable, not just the owner's real 1440x780 laptop size —
// no sideways scroll, and the compact-pass dialog still fits.
test('list, detail and the create dialog stay usable and scroll-free at 960px wide', async ({ page, request }) => {
  const item = await seedWorkItem(request, { status: 'Active' });

  await page.goto('/view/open');
  const hasHorizontalScroll = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasHorizontalScroll).toBe(false);

  await gotoDetail(page, item.work_item_id);
  await expect(page.getByRole('button', { name: 'All items' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Update' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeLessThanOrEqual(928); // 960 - 32px gutter
});
