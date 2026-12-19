import { expect, test, type Locator } from '@playwright/test';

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
  await page.locator('#td-factor').fill('0');
  await expect(page.locator('#td-factor')).toHaveAttribute('aria-invalid', 'true');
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
  await button('Duplicate ramp 1').click();
  await expect(page.locator('#ramp-1-start')).toHaveValue('25');
  await page.locator('#ramp-0-rate').press('Enter');
  await expect(page.locator('#ramp-1-rate')).toBeFocused();
  await button('Delete ramp 2').click();
  await button('Add Ramp').click();
  await page.locator('#ramp-1-rate').fill('0');
  await expect(page.locator('#ramp-1-rate')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('Check ramp settings')).toBeVisible();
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

test('invalid method inputs survive navigation and jump back to the correct field', async ({ page }, info) => {
  await page.setViewportSize({ width: 1366, height: 820 });
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Calibration').click();
  const table = page.getByRole('table', { name: 'Standards' });
  await expect(table).toBeVisible();
  expect(await table.evaluate(el => el.scrollWidth <= el.parentElement!.clientWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('standards.png') });
  await button("Beer's Law Quant").click();
  const end = page.getByLabel('Signal End');
  await end.fill('');
  await expect(end).toHaveValue('');
  await expect(page.getByText(/Preview paused/)).toBeVisible();
  await page.screenshot({ path: info.outputPath('quant.png') });
  await button('Corrections').click();
  await button('Save draft').click();
  await page.getByText('Jump to field').click();
  await expect(end).toBeFocused();
  await end.fill('265');
  await page.locator('#q-std-tol').fill('-1');
  await expect(page.getByText('Standard tolerance must be greater than 0%')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Standard Tolerance' }).click();
  await expect(page.getByRole('tab', { name: 'Issues (0)' })).toBeVisible();
  await button('Corrections').click();
  const expiration = page.locator('#baseline-expiration');
  await expiration.fill('1.5');
  await expect(expiration).toHaveAttribute('aria-invalid', 'true');
  await page.screenshot({ path: info.outputPath('corrections.png') });
  await expiration.fill('');
  await expect(expiration).toHaveValue('');
  await button('Output & Options').click();
  await page.getByText('Jump to field').click();
  await expect(expiration).toBeFocused();
  await page.getByLabel('Never Expire').click();
  await expect(expiration).toBeDisabled();
  await expect(expiration).toHaveValue('8');
  await expect(page.getByRole('tab', { name: 'Issues (0)' })).toBeVisible();
  await button('Output & Options').click();
  const digits = page.getByRole('combobox', { name: /Digits/ });
  await digits.click();
  await page.getByRole('option', { name: '0', exact: true }).click();
  await expect(page.getByText('12.3456789 → 12', { exact: true })).toBeVisible();
  await page.getByText('Sig. Figures').click();
  await expect(page.getByText('12.3456789 → 12.35')).toBeVisible();
  await digits.click();
  await expect(page.getByRole('option', { name: '0', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByText('Decimal Places').click();
  await expect(digits).toHaveText('0');
  await page.screenshot({ path: info.outputPath('output.png') });
});

function pasteResponses(first: Locator, text: string) {
  return first.evaluate((el, value) => {
    const data = new DataTransfer();
    data.setData('text/plain', value);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}

test('calibration responses support row navigation and atomic column paste', async ({ page }, info) => {
  await page.goto('/');
  await page.getByRole('button', { name: "Beer's Law Quant" }).click();
  await page.getByRole('combobox', { name: 'Baseline Mode' }).click();
  await page.getByRole('option', { name: 'None', exact: true }).click();
  await expect(page.getByLabel('Base Point 1')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open Calibration' }).click();
  const first = page.getByLabel('STD_10 response');
  const second = page.getByLabel('STD_50 response');
  await first.fill('0.3');
  await first.press('Enter');
  await expect(second).toBeFocused();
  await second.press('Shift+Enter');
  await expect(first).toBeFocused();
  for (const invalid of ['1\n2\n3\n4', '1\nx', '1\t2']) {
    await pasteResponses(first, invalid);
    await expect(first).toHaveValue('0.3');
    await expect(second).toHaveValue('');
  }
  await pasteResponses(first, '0.1\r\n0.5\r\n1\r\n');
  await expect(page.getByText('3 / 3 responses')).toBeVisible();
  await expect(page.getByText('R² = 1.000000')).toBeVisible();
  await expect(first).toBeFocused();
  await page.keyboard.press('Control+z');
  await expect(first).toHaveValue('0.3');
  await expect(second).toHaveValue('');
  const third = page.getByLabel('STD_100 response');
  await expect(third).toHaveValue('');
  await first.press('Control+y');
  await expect(second).toHaveValue('0.5');
  await expect(third).toHaveValue('1');
  await first.press('Control+z');
  await first.press('Control+a');
  await first.press('7');
  await first.press('Control+z');
  await expect(first).toHaveValue('0.3');
  await expect(second).toHaveValue('');
  await page.getByRole('button', { name: 'Open Sample Info' }).click();
  await expect(page.getByText('Total rows')).toBeVisible();
  await page.screenshot({ path: info.outputPath('samples.png'), animations: 'disabled' });
});

test('preview follows the selected section and output precision', async ({ page }, info) => {
  await page.goto('/');
  await page.setViewportSize({ width: 1280, height: 800 });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Corrections').click();
  await expect(page.getByText('Baseline settings')).toBeVisible();
  await page.getByLabel('Never Expire').check();
  await expect(page.getByText('Never', { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('baseline.png'), animations: 'disabled' });
  await button('Output & Options').click();
  await expect(page.getByText('Number format')).toBeVisible();
  await expect(page.getByText('Scan Range & Lamp Switch')).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Digits' }).click();
  await page.getByRole('option', { name: '2', exact: true }).click();
  await expect(page.getByText('123.46', { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('format.png'), animations: 'disabled' });
});

test('calibration responses reject empty leading and trailing clipboard columns', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Calibration', exact: true }).click();
  const first = page.getByLabel('STD_10 response');
  await first.fill('0.3');
  for (const text of ['\t0.1\n\t0.5', '0.1\t\r\n0.5\t\r\n']) {
    await pasteResponses(first, text);
    await expect(first).toHaveValue('0.3');
    await expect(page.getByLabel('STD_50 response')).toHaveValue('');
    await expect(page.getByText(/Paste one numeric response/).first()).toBeVisible();
  }
});

test('quant fields and number previews stack in narrow containers', async ({ page }, info) => {
  await page.goto('/');
  // Exercise widths below the desktop panel minimum without changing the workbench layout.
  const constrain = (field: Locator, width: number) => field.evaluate((el, size) => {
    for (let node: HTMLElement | null = el as HTMLElement; node; node = node.parentElement) {
      if (getComputedStyle(node).containerType === 'inline-size') {
        node.style.width = size + 'px';
        return;
      }
    }
    throw new Error('Missing inline-size container');
  }, width);
  await page.getByRole('button', { name: "Beer's Law Quant" }).click();
  const start = page.getByLabel('Signal Start');
  const end = page.getByLabel('Signal End');
  await constrain(start, 286);
  await expect.poll(async () => (await end.boundingBox())!.y - (await start.boundingBox())!.y).toBeGreaterThan(0);
  await constrain(start, 400);
  await expect.poll(async () => (await end.boundingBox())!.y - (await start.boundingBox())!.y).toBe(0);
  await page.getByRole('button', { name: 'Output & Options' }).click();
  const numbers = page.locator('dl').filter({ hasText: '0.000123456' });
  await constrain(numbers, 210);
  const label = numbers.locator('dt').first();
  const value = numbers.locator('dd').first();
  await expect.poll(async () => (await value.boundingBox())!.y - (await label.boundingBox())!.y).toBeGreaterThan(0);
  for (const field of [label, value]) {
    await expect(field).toHaveCSS('text-align', 'right');
    await expect(field).toHaveCSS('font-variant-numeric', /lining-nums.*tabular-nums|tabular-nums.*lining-nums/);
  }
  for (const mode of ['LightStandard', 'LightCompact', 'DarkCompact', 'DarkStandard']) {
    if (mode === 'DarkCompact') await page.getByLabel('Switch to dark theme').click();
    if (mode === 'LightCompact' || mode === 'DarkStandard') {
      await page.getByLabel(mode === 'LightCompact' ? 'Switch to compact density' : 'Switch to standard density').click();
    }
    await numbers.screenshot({ path: info.outputPath(mode + '.png'), animations: 'disabled' });
  }
});
