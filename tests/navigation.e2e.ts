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

test('instrument status stays to the right of the audit trail', async ({ page }, info) => {
  await page.goto('/');
  const header = page.getByRole('banner');
  const footer = page.getByRole('contentinfo', { name: 'Workbench Status' });
  const instrument = footer.getByRole('status', { name: 'Instrument status' });
  await expect(instrument.getByText('Lambda 365+', { exact: true })).toBeVisible();
  await expect(instrument.getByText('Ready', { exact: true })).toBeVisible();
  await expect(header.getByText('Lambda 365+', { exact: true })).toHaveCount(0);

  const audit = footer.getByRole('button', { name: /Audit trail/ });
  for (const mode of ['LightStandard', 'LightCompact', 'DarkCompact', 'DarkStandard']) {
    if (mode === 'LightCompact') await header.getByText('Standard', { exact: true }).click();
    if (mode === 'DarkCompact') await header.getByLabel('Switch to dark theme').click();
    if (mode === 'DarkStandard') await header.getByText('Compact', { exact: true }).click();

    await expect(instrument).toBeInViewport({ ratio: 1 });
    const button = await audit.boundingBox();
    const status = await instrument.boundingBox();
    expect(status!.x).toBeGreaterThan(button!.x + button!.width);
    await footer.screenshot({ path: info.outputPath(mode + '.png'), animations: 'disabled' });
  }
});

test('method editor keeps the status bar visible across window sizes', async ({ page }, info) => {
  await page.goto('/');
  const footer = page.getByRole('contentinfo', { name: 'Workbench Status' });
  await expect(page.getByLabel('Start Wavelength')).toBeVisible();
  for (const [width, height] of [[1920, 903], [1280, 600], [1024, 520]]) {
    await page.setViewportSize({ width, height });
    await expect(footer).toBeInViewport({ ratio: 1 });
    await expect(footer.getByRole('status', { name: 'Instrument status' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('tab', { name: 'Issues (0)' })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath('editor-' + width + '.png'), animations: 'disabled' });
  }
  await page.getByRole('button', { name: 'Back to Methods' }).click();
  await expect(page.getByLabel('Start Wavelength')).toHaveCount(0);
  await expect(footer).toContainText('Methods library');
});
