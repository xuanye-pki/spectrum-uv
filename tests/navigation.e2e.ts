import { expect, test } from '@playwright/test';

test('system navigation remains available from the sidebar and keyboard', async ({ page }) => {
  await page.goto('/');
  const header = page.getByRole('banner');
  await expect(header.getByText('Spectrum UV', { exact: true })).toBeVisible();
  await expect(header.getByText('UV-Vis Workbench')).toHaveCount(0);
  await expect(header.getByRole('button', { name: /system navigation/i })).toHaveCount(0);

  const collapse = page.getByRole('button', { name: 'Collapse system navigation' });
  const expand = page.getByRole('button', { name: 'Expand system navigation' });
  await collapse.click();
  await expand.click();
  await expect(collapse).toBeVisible();
  await page.keyboard.press('Control+b');
  await expect(expand).toBeVisible();
  await page.keyboard.press('Control+b');
  await expect(collapse).toBeVisible();
});
