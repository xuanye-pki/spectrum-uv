import { expect, test } from '@playwright/test';

test('edit type-specific methods and switch documents', async ({ page }, info) => {
  page.on('pageerror', error => { throw error; });
  const click = (name: string) => page.getByText(name, { exact: true }).first().click();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const openWorkspaces = page.getByRole('navigation', { name: 'Open workspaces' });
  const create = async () => {
    await openWorkspaces.getByRole('button', { name: 'Methods', exact: true }).click();
    await button('New Method').click();
  };
  await page.goto('/');
  await expect(page).toHaveTitle(/Spectrum UV/);
  await click('Calibration');
  for (const level of [10, 50, 100]) {
    await page.getByLabel('STD_' + level + ' response').fill(String(level / 100));
  }
  await expect(page.getByText('R² = 1.000000')).toBeVisible();
  await page.screenshot({ path: info.outputPath('calibration.png') });
  await openWorkspaces.getByRole('button', { name: /^Protein_BCA/ }).click();
  await expect(page.getByLabel('STD_10 response')).toBeDisabled();
  await create();
  await button('Lambda 35 Peak').click();
  await expect(page.getByRole('button', { name: /^Thermal Denaturation/ })).toBeDisabled();
  await page.getByRole('group', { name: 'Method Type' }).getByRole('button', { name: /^Time Drive/ }).click();
  await button('Create Method').click();
  const duration = page.locator('#td-duration');
  await duration.fill('0');
  await expect(page.getByText('Est. Points: —')).toBeVisible();
  await duration.fill('363');
  for (const unit of ['Hours', 'Minutes', 'Seconds']) {
    await page.getByRole('combobox', { name: /Time Unit/ }).click();
    await page.getByRole('option', { name: unit, exact: true }).click();
    await expect(page.getByText('Est. Points: 37')).toBeVisible();
  }
  await expect(duration).toHaveValue('363');
  await duration.fill('120');
  await expect(page.getByText('Est. Points: 13')).toBeVisible();
  await click('Rate');
  await click('Calculate Enzyme Activity');
  await page.locator('#td-factor').fill('12');
  await click('Endpoint Analysis');
  await click('Calculate Substrate Concentration');
  await page.locator('#td-weight').fill('150');
  await page.screenshot({ path: info.outputPath('rate.png') });
  await create();
  await button('Lambda 365+').click();
  await page.getByRole('group', { name: 'Method Type' }).getByRole('button', { name: /^Thermal Denaturation/ }).click();
  await button('Create Method').click();
  await page.locator('#dc-wavelength').fill('280');
  await page.locator('#dc-wavelength').press('Enter');
  await expect(page.getByText('260, 280 nm', { exact: true })).toBeVisible();
  await click('Ramp');
  await button('Add Ramp').click();
  await page.locator('#ramp-1-rate').fill('2');
  await expect(page.getByText('105.00 min')).toBeVisible();
  for (const mode of ['LightStandard', 'LightCompact', 'DarkCompact', 'DarkStandard']) {
    if (mode === 'DarkCompact') await page.getByLabel('Switch to dark theme').click();
    if (mode === 'LightCompact' || mode === 'DarkStandard') await click(mode === 'LightCompact' ? 'Standard' : 'Compact');
    await page.screenshot({ path: info.outputPath(mode + '.png'), animations: 'disabled' });
  }
  await button('Delete ramp 2').click();
  await expect(page.getByText('70.00 min')).toBeVisible();
  await openWorkspaces.getByRole('button', { name: /^DNA_Purity/ }).click();
  await click('Calibration');
  await expect(page.getByText('R² = 1.000000')).toBeVisible();
});

test('single standard prompts for a missing response at an existing level', async ({ page }) => {
  await page.goto('/');
  await page.getByText("Beer's Law Quant", { exact: true }).first().click();
  await page.getByRole('combobox', { name: /Calibration Type/ }).click();
  await page.getByRole('option', { name: 'Single Standard' }).click();
  await page.getByText('Calibration', { exact: true }).first().click();
  await expect(page.getByText('Complete standard responses')).toBeVisible();
  await page.getByLabel('STD_10 response').fill('0.25');
  await expect(page.getByText('Complete standard responses')).toHaveCount(0);
  await expect(page.getByText('a1 = 0.025')).toBeVisible();
});
