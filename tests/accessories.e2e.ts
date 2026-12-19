import { expect, test } from '@playwright/test';

test('configure accessories and edit a sample override', async ({ page }, info) => {
  await page.goto('/');
  const tab = (name: string) => page.getByText(name, { exact: true }).first().click();
  await tab('Accessories');
  await page.getByLabel('Enable AutoSampler').click();
  await page.getByRole('button', { name: 'Return', exact: true }).click();
  await page.getByLabel('Probe Depth', { exact: true }).fill('120');
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await tab('Sample Info');
  await tab('Accessories');
  await page.locator('#accessory-autoSampler').click();
  await expect(page.locator('#acc-depth')).toHaveValue('120');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.locator('#acc-depth').fill('200');
  await page.locator('#acc-depth').blur();
  await expect(page.locator('#acc-depth')).toHaveValue('200');
  await page.keyboard.press('Control+s');
  await expect(page.getByText(/Probe Depth must be/).first()).toBeVisible();
  await expect(page.getByText('Unsaved draft', { exact: true })).toBeVisible();
  await page.keyboard.press('Control+Shift+s');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('#accessory-cellChanger').click();
  await page.getByText(/Probe Depth must be/).first().click();
  await expect(page.locator('#acc-depth')).toHaveValue('200');
  await page.locator('#acc-depth').press('Escape');
  await expect(page.locator('#acc-depth')).toHaveValue('120');
  for (const mode of ['LightStandard', 'LightCompact', 'DarkCompact', 'DarkStandard']) {
    if (mode === 'DarkCompact') await page.getByLabel('Switch to dark theme').click();
    if (mode === 'LightCompact' || mode === 'DarkStandard') await tab(mode === 'LightCompact' ? 'Standard' : 'Compact');
    await page.screenshot({ path: info.outputPath(mode + '.png'), animations: 'disabled' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.locator('#acc-depth')).toBeVisible();
    expect(await page.locator('#acc-depth').evaluate(el => {
      for (let node = el.parentElement; node; node = node.parentElement) {
        if (node.scrollWidth > node.clientWidth + 2) return node.className;
      }
      return '';
    })).toBe('');
    await page.screenshot({ path: info.outputPath('narrow-' + mode + '.png'), animations: 'disabled' });
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  await tab('Sample Info');
  const field = (key: string) => page.locator('.ag-row[row-index="0"] [col-id="' + key + '"]').first();
  await expect(field('asSampleCell')).toHaveText('2');
  await field('asSampleCell').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(field('asReturnCell')).toHaveText('Original');
  const depth = field('asProbeDepth');
  await depth.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('108');
  await page.keyboard.press('Enter');
  await expect(depth).toHaveText('108');
  await page.getByRole('tab', { name: 'Inspector' }).click();
  await page.getByRole('combobox', { name: /Return Position/ }).click();
  await page.getByRole('option', { name: '3', exact: true }).click();
  await tab('Accessories');
  await page.locator('#accessory-autoSampler').click();
  await page.getByRole('button', { name: 'Flush', exact: true }).click();
  await expect(page.getByText(/1 pending sample/)).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Flush', exact: true }).click();
  await page.getByRole('button', { name: 'Reset Positions' }).click();
  await page.keyboard.press('Control+z');
  await expect(page.getByRole('button', { name: 'Return', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Enable AutoSampler').click();
  await tab('Sample Info');
  await expect(depth).toHaveCount(0);
});

for (const model of ['Lambda 365+', 'Lambda 365', 'Lambda 35 Peak', 'Lambda 45']) {
  test(model + ' offers supported hardware controls', async ({ page }, info) => {
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Open workspaces' }).getByRole('button', { name: 'Methods', exact: true }).click();
    await button('New Method').click();
    await button(model).click();
    await page.getByRole('group', { name: 'Method Type' }).getByRole('button', { name: /^Time Drive/ }).click();
    await button('Create Method').click();
    await page.getByText('Accessories', { exact: true }).first().click();
    const ptck = model.startsWith('Lambda 365');
    const peak = model === 'Lambda 35 Peak';
    await expect(page.getByLabel('Enable Magnetic Stirrer')).toHaveCount(model === 'Lambda 365+' ? 1 : 0);
    await expect(page.getByLabel('Enable Sipper')).toHaveCount(peak ? 0 : 1);
    await expect(page.getByLabel('Enable Peltier')).toHaveCount(peak ? 0 : 1);
    const cells = page.getByRole('combobox', { name: 'Cell Changer Model' });
    if (peak) {
      await expect(cells).toBeDisabled();
      await expect(cells).toHaveText('8+1');
      return;
    }
    await page.getByLabel('Enable Sipper').click();
    await expect(page.getByLabel('Pump Speed', { exact: true })).toHaveCount(ptck ? 1 : 0);
    await page.getByLabel('Enable Peltier').click();
    if (!ptck) {
      await expect(page.getByLabel('External Temperature Probe')).toBeVisible();
      return;
    }
    await page.getByLabel('Predicted', { exact: true }).click();
    await expect(page.getByRole('combobox', { name: 'Monitor' })).toHaveAttribute('aria-disabled', 'true');
    await page.screenshot({ path: info.outputPath('temperature.png'), animations: 'disabled' });
    await page.locator('#accessory-cellChanger').click();
    await cells.click();
    await expect(page.getByRole('option')).toHaveText(['1+1', '6+1']);
    await page.getByRole('option', { name: '6+1' }).click();
    await button('Fixed Cell').click();
    await page.getByRole('button', { name: /^1\s*AZ$/ }).click();
    await expect(page.getByRole('combobox', { name: 'Autozero Cell' })).toHaveText('1');
    await page.screenshot({ path: info.outputPath('positions.png'), animations: 'disabled' });
    await page.getByLabel('Enable Peltier').click();
    await page.locator('#accessory-cellChanger').click();
    await expect(cells).toHaveText('8+1');
    await cells.click();
    await expect(page.getByRole('option')).toHaveText(['5+1', '8+1']);
  });
}
