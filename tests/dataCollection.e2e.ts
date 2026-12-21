import { expect, test } from '@playwright/test';

test('range, save paths, scan speed and cycle validation agree', async ({ page }, info) => {
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('Timed Interval')).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Scan Speed' }).click();
  await page.getByRole('option', { name: '1920 nm/min' }).click();
  await expect(page.getByText('Data interval adjusted from 1.00 to 2.00 nm')).toBeVisible();
  await expect(page.getByText('Est. Points: 101')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(page.getByText('Est. Points: 201')).toBeVisible();
  await expect(page.getByText(/Data interval adjusted/)).toHaveCount(0);
  const end = page.getByLabel('End Wavelength');
  await end.fill('195');
  await expect(page.getByText('Est. Points: —')).toBeVisible();
  await expect(page.getByText(/Preview paused/)).toBeVisible();
  for (const action of ['Save draft', 'Save As', 'Control+Shift+s']) {
    await page.getByRole('tab', { name: 'Preview' }).click();
    if (action.startsWith('Control')) await page.keyboard.press(action);
    else await button(action).click();
    await expect(page.getByRole('tab', { name: 'Issues (1)' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await end.fill('400');
  const count = page.getByLabel('Cycle Count');
  await count.fill('1000');
  await expect(count).toHaveAttribute('aria-invalid', 'true');
  await page.getByText('Jump to field').click();
  await expect(count).toBeFocused();
  await count.fill('3');
  await expect(page.getByText('3 cycles · Est. total: 75.0 s')).toBeVisible();
  await button('Timed Interval').click();
  await expect(page.getByText('Per scan: 25.0 s')).toBeVisible();
  await expect(page.getByText('3 cycles · Est. total: ≥ 75.0 s')).toBeVisible();
  await expect(page.getByText(/Cycle interval must exceed/)).toBeVisible();
  const interval = page.locator('#dc-cycle-interval');
  await interval.fill('40');
  await expect(page.getByText('3 cycles · Est. total: 105.0 s')).toBeVisible();
  await expect(page.getByText(/Cycle interval must exceed/)).toHaveCount(0);
  await interval.fill('1');
  await page.getByRole('combobox', { name: 'Cycle Interval unit' }).click();
  await page.getByRole('option', { name: 'min', exact: true }).click();
  await expect(page.getByText('3 cycles · Est. total: 145.0 s')).toBeVisible();
  await end.fill('195');
  await expect(page.getByText('3 cycles · Est. total: —')).toBeVisible();
  await end.fill('400');
  const modeGroup = page.getByRole('group', { name: 'Cycle Mode' });
  const cycleLayout = async () => {
    const [field, group] = await Promise.all([count.boundingBox(), modeGroup.boundingBox()]);
    if (!field || !group) return 'hidden';
    return group.y >= field.y + field.height ? 'stacked' : 'inline';
  };
  // Switching from one card per row to two makes each card narrower.
  await expect.poll(cycleLayout).toBe('inline');
  await button('Collapse system navigation').click();
  await page.setViewportSize({ width: 1560, height: 900 });
  await expect.poll(cycleLayout).toBe('stacked');
  await page.screenshot({ path: info.outputPath('narrow-cycles.png'), animations: 'disabled' });
  await button('Hide inspector dock').click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(cycleLayout).toBe('inline');
  for (const mode of ['LightStandard', 'LightCompact', 'DarkCompact', 'DarkStandard']) {
    if (mode === 'DarkCompact') await button('Switch to dark theme').click();
    if (mode === 'LightCompact' || mode === 'DarkStandard') {
      await button(mode === 'LightCompact' ? 'Switch to compact density' : 'Switch to standard density').click();
    }
    await page.mouse.move(20, 700);
    await page.screenshot({ path: info.outputPath(mode + '.png'), animations: 'disabled' });
  }
});

test('discrete wavelengths are added atomically and pending text stays in its document', async ({ page }, info) => {
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const openWorkspaces = page.getByRole('navigation', { name: 'Open workspaces' });
  const workspaceTab = (name: string) =>
    openWorkspaces.getByRole('button', { name: new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:\\s|$)') });
  async function create() {
    await openWorkspaces.getByRole('button', { name: 'Methods', exact: true }).click();
    await button('New Method').click();
    await button('Lambda 35 Peak').click();
    await page.getByRole('group', { name: 'Method Type' }).getByRole('button', { name: /^Wavelength Program/ }).click();
    await button('Create Method').click();
    await expect(page.locator('#dc-wavelength')).toBeVisible();
    return page.getByRole('main').getByRole('heading', { name: /^New_WavelengthProgram/ }).innerText();
  }
  const first = await create();
  const input = page.locator('#dc-wavelength');
  await expect(page.getByText('Data Interval')).toHaveCount(0);
  await input.fill('245, 1200, 600');
  await button('Add').click();
  await expect(input).toHaveValue('245, 1200, 600');
  await expect(page.getByText(/Value 2 \(1200\)/)).toBeVisible();
  await expect(button('245 nm')).toHaveCount(0);
  await input.fill('245, 600');
  await input.press('Enter');
  await expect(button('600 nm')).toBeVisible();
  await expect(page.getByText('Selected Wavelengths')).toBeVisible();
  await page.getByLabel('Cycle Count').fill('3');
  await button('Timed Interval').click();
  await expect(page.getByText('3 cycles · Est. total: 27.5 s')).toBeVisible();
  await page.screenshot({ path: info.outputPath('discrete.png') });
  await input.fill('311');
  const second = await create();
  await expect(input).toHaveValue('');
  await input.fill('350');
  await workspaceTab(first).click();
  await expect(input).toHaveValue('311');
  await button('Add').click();
  await expect(button('311 nm')).toBeVisible();
  await workspaceTab(second).click();
  await expect(input).toHaveValue('350');
  await expect(button('311 nm')).toHaveCount(0);
});
