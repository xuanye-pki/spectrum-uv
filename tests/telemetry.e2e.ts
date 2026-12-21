import { expect, test } from '@playwright/test';

test('live readings and accessory details follow instrument events and available space', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  const header = page.getByRole('banner');
  const details = header.getByRole('button', { name: 'Accessory details' });
  await expect(header.getByText('260.00')).toBeVisible();
  // Default connected Bench A starts with attached accessories; clearing them hides the accessory summary.
  await expect(details).toBeVisible();
  const registry = '/src/services/registry.ts';
  await page.evaluate(async (path) => {
    const { telemetry } = (await import(path)).getWorkbenchServices();
    telemetry.emitPeltier(null);
    telemetry.emitAccessories({
      autoSampler: undefined,
      cellChanger: undefined,
      sipper: undefined,
      stirrer: undefined,
    });
  }, registry);
  await expect(details).toHaveCount(0);
  await expect(header.getByRole('img', { name: 'UV lamp (Deuterium): On' })).toBeVisible();
  const align = header.getByText('Align');
  const alignX = (await align.boundingBox())!.x;
  await align.click();
  await expect(header.getByText('0.00', { exact: true })).toBeVisible();
  await align.click();
  await header.screenshot({ path: info.outputPath('default.png') });

  const nav = page.getByRole('navigation', { name: 'System Navigation' });
  const brand = header.getByText('UV', { exact: true }).first().locator('..');
  for (const action of ['Collapse', 'Expand']) {
    await nav.getByRole('button', { name: action + ' system navigation' }).click();
    await expect(header.getByText('Spectrum UV')).toBeVisible({ visible: action === 'Expand' });
    await expect.poll(async () => (await brand.boundingBox())!.width).toBe(action === 'Collapse' ? 48 : 196);
    await expect.poll(async () => (await nav.boundingBox())!.width).toBe((await brand.boundingBox())!.width);
    await page.screenshot({ path: info.outputPath(action + '.png'), clip: { x: 0, y: 0, width: 600, height: 125 } });
  }

  await page.evaluate(async (path) => {
    const { telemetry } = (await import(path)).getWorkbenchServices();
    telemetry.emitRealTime({ ...telemetry.getLatestRealTime(), wavelengthNm: 510.25, measurementValue: null, uvLampOn: false });
    telemetry.emitPeltier({
      controllerKind: 'PTCK', monitor: 'Probe 1', statusDesc: 'Holding', targetTempC: 37,
      isBlockOn: true, blockTempC: 36.98, isProbe1On: true, probe1TempC: 36.85,
      isProbe2On: false, probe2TempC: null, unit: '°C', timestamp: new Date().toISOString(),
      predictedTempC: null, externalProbeTempC: null,
    });
  }, registry);
  await expect(header.getByText('510.25')).toBeVisible();
  await expect(header.getByText('—')).toBeVisible();
  const uvOff = header.getByRole('img', { name: 'UV lamp (Deuterium): Off' });
  const visOn = header.getByRole('img', { name: 'Visible lamp (Tungsten): On' });
  await expect(uvOff).toHaveAttribute('title', 'UV lamp (Deuterium): Off');
  await expect(visOn).toHaveAttribute('title', 'Visible lamp (Tungsten): On');
  await expect(details).toContainText('36.85');
  await details.click();
  const dialog = page.getByRole('dialog', { name: 'Accessory details' });
  await expect(dialog.getByText('36.98 °C')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.evaluate(async (path) => {
    const { telemetry } = (await import(path)).getWorkbenchServices();
    telemetry.emitRealTime({ ...telemetry.getLatestRealTime(), measurementValue: 0.4123 });
    telemetry.emitAccessories({
      autoSampler: { state: 'Running', position: 12, probeDepthMm: 8 },
      cellChanger: { position: 3 }, stirrer: { state: 'On' }, sipper: { state: 'Fault' },
    });
  }, registry);
  await expect(details).toContainText('Fault');
  expect((await align.boundingBox())!.x).toBe(alignX);
  await expect(header.getByText('0.4123')).toBeVisible();
  await header.getByText('Spectrum UV').click();
  await page.setViewportSize({ width: 1920, height: 900 });
  for (const mode of ['LightStandard', 'LightCompact', 'DarkCompact', 'DarkStandard']) {
    if (mode === 'LightCompact') await header.getByText('Standard').click();
    if (mode === 'DarkCompact') await header.getByLabel('Switch to dark theme').click();
    if (mode === 'DarkStandard') await header.getByText('Compact').click();
    await expect(uvOff).toBeVisible();
    await expect(visOn).toBeVisible();
    await header.screenshot({ path: info.outputPath(mode + '.png'), animations: 'disabled' });
  }
  for (const width of [1280, 1024, 900, 768]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(details).toContainText(/\+\d/);
    await expect(header.getByText('0.4123')).toBeInViewport({ ratio: 1 });
    await expect.poll(() => details.evaluate(el =>
      el.getBoundingClientRect().right <= el.parentElement!.getBoundingClientRect().right
    )).toBe(true);
    await header.screenshot({ path: info.outputPath(width + '.png') });
  }
  await details.click();
  await expect(dialog.getByText('Running')).toBeVisible();
  await expect(dialog.getByText('Cell position')).toBeVisible();
  await dialog.screenshot({ path: info.outputPath('details.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(async (path) => {
    const { telemetry } = (await import(path)).getWorkbenchServices();
    telemetry.emitAccessories({ sipper: undefined, stirrer: undefined, autoSampler: undefined });
    telemetry.emitPeltier(null);
  }, registry);
  await expect(details).toContainText('Cell');
  await expect(details).not.toContainText('Temp');
  await expect(details).not.toContainText('Fault');
  await page.evaluate(async (path) => (await import(path)).getWorkbenchServices().telemetry.disconnect(), registry);
  await expect(details).toHaveCount(0);
  await expect(header.getByText('0.4123')).toHaveCount(0);
  expect(errors).toEqual([]);
});
