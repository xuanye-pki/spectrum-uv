import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => { throw error; });
  page.on('console', msg => {
    if (['error', 'warning'].includes(msg.type())) console.log(msg.type(), msg.text());
  });
  await page.goto('/');
  await expect(page).toHaveTitle(/Spectrum UV/);
  await expect(page.locator('vite-error-overlay')).toHaveCount(0);
  await page.getByText('Sample Info', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Format Table' }).click();
});

test('large tables warn only above 2,000 total rows and remain editable', async ({ page }, info) => {
  test.slow();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const warning = page.getByText(/Tables over 2,000 rows/);
  await button('Cancel').click();
  const count = page.locator('#sample-count-input');
  await count.fill('999');
  await count.blur();
  await expect(count).toHaveValue('999');
  await count.fill('996');
  await count.blur();
  await button('Format Table').click();
  // 996 samples and three standards measured twice, plus a blank and a manual control.
  await page.getByLabel('Replicates per sample').fill('2');
  await expect(page.getByText(/· 2000 rows/)).toBeVisible();
  await expect(warning).toHaveCount(0);
  await page.getByLabel('At start of run').check();
  await expect(warning).toContainText('2,001 rows');
  for (const mode of ['LightStandard', 'LightCompact', 'DarkCompact', 'DarkStandard']) {
    if (mode === 'DarkCompact') await page.getByLabel('Switch to dark theme').click();
    if (mode === 'LightCompact' || mode === 'DarkStandard') {
      await page.getByText(mode === 'LightCompact' ? 'Standard' : 'Compact', { exact: true }).first().click();
    }
    await warning.locator('..').screenshot({ animations: 'disabled', path: info.outputPath(mode + '.png') });
  }
  await button('Apply changes').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(warning).toContainText('2,001 rows');
  await button('Add Row').click();
  await expect(warning).toContainText('2,003 rows');
  await count.fill('995');
  await count.blur();
  await expect(warning).toHaveCount(0);
});

test('single and multiline padding matches across densities and themes', async ({ page }, info) => {
  await page.getByRole('tab', { name: 'Columns' }).click();
  await page.getByRole('button', { name: 'Add column' }).click();
  await page.getByRole('menuitem', { name: 'Text Selection' }).click();
  const settings = page.getByRole('complementary', { name: 'Table settings' });
  const name = settings.getByLabel('Name', { exact: true });
  const choices = settings.getByLabel('Choices (one per line)');
  await name.fill('Batch');
  await choices.fill('Batch A\nBatch B');
  await choices.blur();
  await page.evaluate(() => document.fonts.ready);
  for (const mode of ['LightStandard', 'LightCompact', 'DarkCompact', 'DarkStandard']) {
    if (mode === 'DarkCompact') await page.getByLabel('Switch to dark theme').click();
    if (mode === 'LightCompact' || mode === 'DarkStandard') {
      await page.getByText(mode === 'LightCompact' ? 'Standard' : 'Compact', { exact: true }).first().click();
    }
    await settings.screenshot({ animations: 'disabled', path: info.outputPath(mode + '.png') });
    const insets = (field: typeof name) => field.evaluate(el => {
      const box = el.closest('.MuiOutlinedInput-root')!.getBoundingClientRect();
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const line = parseFloat(style.lineHeight);
      const single = el.tagName === 'INPUT';
      return {
        left: rect.left - box.left + parseFloat(style.paddingLeft),
        right: box.right - rect.right + parseFloat(style.paddingRight),
        top: single ? (box.height - line) / 2 : rect.top - box.top + parseFloat(style.paddingTop),
        bottom: single ? (box.height - line) / 2 : box.bottom - rect.bottom + parseFloat(style.paddingBottom),
      };
    });
    expect.soft(await insets(choices), mode).toEqual(await insets(name));
  }
});

test('sequence rebuild, undo, redo and discard', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true }).last();
  await expect(button('Apply changes')).toBeDisabled();
  await page.getByLabel('Replicates per sample').fill('2');
  await page.getByRole('combobox', { name: 'Sequence' }).click();
  await page.getByRole('option', { name: 'By Replicate' }).click();
  await page.getByLabel('At start of run').check();
  await expect(page.getByText(/10 measurements · 2 controls · 13 rows/)).toBeVisible();
  await expect(page.getByText('Replicate 2', { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('sequence.png'), animations: 'disabled' });
  await button('Apply changes').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(button('Format Table')).toBeVisible();
  await expect(page.getByText('Replicate 2', { exact: true }).first()).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(page.getByText('Replicate 2', { exact: true })).toHaveCount(0);
  await page.keyboard.press('Control+y');
  await expect(page.getByText('Replicate 2', { exact: true }).first()).toBeVisible();
  await button('Format Table').click();
  await button('Sample identification').click();
  await page.getByLabel('Sample ID prefix').fill('Lot_');
  await button('Cancel').click();
  await button('Discard').click();
  await button('Format Table').click();
  await button('Sample identification').click();
  await expect(page.getByLabel('Sample ID prefix')).toHaveValue('Sample_');
});

test('column editor and theme matrix', async ({ page }, info) => {
  const settings = page.getByRole('complementary', { name: 'Table settings' });
  for (const [i, name] of ['LightStandard', 'LightCompact', 'DarkCompact', 'DarkStandard'].entries()) {
    if (i === 2) await page.getByLabel('Switch to dark theme').click();
    if (i === 1 || i === 3) await page.getByText(i === 1 ? 'Standard' : 'Compact', { exact: true }).first().click();
    await expect(settings).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: info.outputPath(name + '.png') });
  }
  await page.getByRole('columnheader', { name: 'Concentration' }).click();
  await expect(settings.getByLabel('Name', { exact: true })).toHaveValue('Concentration');
  await settings.getByRole('combobox', { name: 'Number format' }).click();
  await page.getByRole('option', { name: 'Decimal places' }).click();
  await expect(page.locator('[row-id="s2"] [col-id="concentration"]')).toHaveText('10.000');
  const digits = settings.getByRole('spinbutton', { name: 'Decimal places' });
  for (const invalid of ['-1', '101', '']) {
    await digits.fill(invalid);
    await expect(page.getByRole('button', { name: 'Apply changes' })).toBeDisabled();
  }
  await digits.fill('2');
  await settings.getByText('Add column').click();
  await page.getByRole('menuitem', { name: 'Data Entry' }).click();
  await settings.getByLabel('Name', { exact: true }).fill('Batch');
  await settings.getByLabel('Mandatory').check();
  await settings.getByLabel('Data protection').check();
  await page.screenshot({ animations: 'disabled', path: info.outputPath('Batch.png') });
  await expect(page.getByRole('columnheader', { name: /Batch/ })).toBeVisible();
  await page.getByRole('button', { name: 'Apply changes' }).click();
  const dialog = page.getByRole('dialog');
  await page.locator('.ag-body-horizontal-scroll-viewport').evaluate(el => el.scrollLeft = el.scrollWidth);
  await expect(page.getByRole('columnheader', { name: /Batch/ })).toBeVisible();
  const cell = page.getByRole('gridcell', { name: 'Required' }).first();
  await cell.click();
  await page.keyboard.type('B01');
  await page.keyboard.press('Enter');
  await expect(dialog.getByText(/Edit protected data/)).toBeVisible();
  await dialog.getByText('Cancel').click();
  await expect(cell).toHaveText('Required');
  await page.getByRole('tab', { name: 'Inspector' }).click();
  const batch = page.getByRole('textbox', { name: /Batch/ });
  await batch.fill('B02');
  await batch.blur();
  await expect(dialog.getByText(/Edit protected data/)).toBeVisible();
  await dialog.getByText('Cancel').click();
  await expect(batch).toHaveValue('');
});

test('approved method is read-only', async ({ page }) => {
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByText('Protein_BCA_562', { exact: true }).first().click();
  await page.getByText('Sample Info', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Format Table' }).click();
  await expect(page.getByLabel('Replicates per sample')).toBeDisabled();
  await page.getByRole('tab', { name: 'Columns' }).click();
  await expect(page.getByRole('button', { name: 'Add column' })).toBeDisabled();
});

test('solid preparation computes concentration in the grid', async ({ page }) => {
  await page.getByRole('combobox', { name: 'Preparation columns' }).click();
  await page.getByRole('option', { name: 'Dissolved Solid', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Preparation volume' }).check();
  await page.getByRole('spinbutton', { name: 'Preparation volume' }).fill('10');
  await expect(page.locator('[row-id="s2"] [col-id="volume"]')).toHaveText('10');
  await page.getByRole('button', { name: 'Apply changes' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const row = page.locator('[row-id="s2"]');
  await row.locator('[col-id="weight"]').click();
  await page.keyboard.type('5');
  await page.keyboard.press('Enter');
  await page.locator('.ag-body-horizontal-scroll-viewport').evaluate(el => el.scrollLeft = el.scrollWidth);
  await expect(row.locator('[col-id="concentration"]')).toHaveText('0.5');
  await expect(row.locator('[col-id="factor"]')).toHaveText('2');
});

test('draft survives method switching and cancel restores the previous dock', async ({ page }) => {
  await page.getByLabel('Replicates per sample').fill('3');
  await page.getByText('Protein_BCA_562', { exact: true }).first().click();
  await expect(page.getByText('Table preview')).toHaveCount(0);
  await page.getByText('DNA_Purity_260_280', { exact: true }).first().click();
  await expect(page.getByLabel('Replicates per sample')).toHaveValue('3');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByRole('tab', { name: 'Preview' })).toBeVisible();
  await expect(page.getByText('Replicate 3', { exact: true })).toHaveCount(0);
});

test('drag a column, hide it and cancel the draft', async ({ page }) => {
  await page.getByRole('tab', { name: 'Columns' }).click();
  const headers = page.getByRole('columnheader');
  const original = await headers.allTextContents();
  await expect(page.locator('[row-id="s2"] [col-id="sampleId"]')).toBeVisible();
  const column = (name: string) => page.getByRole('button', { name, exact: true }).locator('..');
  const target = await page.getByRole('columnheader', { name: 'Concentration' }).getAttribute('aria-colindex');
  await column('Comments').dragTo(column('Concentration'));
  await expect(page.getByRole('columnheader', { name: 'Comments' })).toHaveAttribute('aria-colindex', target!);
  await page.getByLabel('Show Comments').uncheck();
  await expect(page.getByRole('columnheader', { name: 'Comments' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByRole('button', { name: 'Format Table' })).toBeVisible();
  await page.getByRole('button', { name: 'Format Table' }).click();
  await expect(headers).toHaveText(original);
});

test('Inspector commits a description once and respects hidden columns', async ({ page }) => {
  await page.getByRole('tab', { name: 'Columns' }).click();
  await page.getByLabel('Show Comments').uncheck();
  await page.getByRole('button', { name: 'Apply changes' }).click();
  await page.getByRole('tab', { name: 'Inspector' }).click();
  await expect(page.getByLabel('Comments')).toHaveCount(0);
  const field = page.getByRole('textbox', { name: 'Description' });
  await field.pressSequentially('Buffer');
  await field.press('Enter');
  const cell = page.locator('[row-id="s5"] [col-id="description"]');
  await expect(cell).toHaveText('Buffer');
  await page.keyboard.press('Control+z');
  await expect(cell).toHaveText('—');
  await expect(field).toHaveValue('');
});

test('removing repeats requires confirmation', async ({ page }) => {
  await page.getByLabel('Replicates per sample').fill('2');
  await page.getByRole('button', { name: 'Apply changes' }).click();
  await page.getByRole('button', { name: 'Format Table' }).click();
  await page.getByLabel('Replicates per sample').fill('1');
  await page.getByRole('button', { name: 'Apply changes' }).click();
  await expect(page.getByRole('dialog')).toContainText('remove rows');
});

test('Scan accepts fractional Factor edits and omits concentration', async ({ page }) => {
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Methods', exact: true }).last().click();
  await page.getByRole('button', { name: 'New Method' }).click();
  await page.getByRole('dialog').getByText('Scan', { exact: true }).dblclick();
  await page.getByText('Sample Info', { exact: true }).first().click();
  await page.getByRole('tab', { name: 'Inspector' }).click();
  const factor = page.getByRole('textbox', { name: 'Factor' });
  await factor.fill('');
  await expect(factor).toHaveValue('');
  await factor.pressSequentially('1.25');
  await factor.blur();
  await expect(page.locator('[row-id="s1"] [col-id="factor"]')).toHaveText('1.25');
  await expect(page.getByRole('columnheader', { name: 'Concentration' })).toHaveCount(0);
});

test('optional selections clear and incomplete favorites are blocked', async ({ page }) => {
  await page.getByRole('tab', { name: 'Columns' }).click();
  await page.getByRole('button', { name: 'Add column' }).click();
  await page.getByRole('menuitem', { name: 'Text Selection' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Lot');
  await expect(page.getByRole('button', { name: 'Add to favorites' })).toBeDisabled();
  await page.getByLabel('Choices (one per line)').fill('Alpha');
  await page.getByRole('button', { name: 'Apply changes' }).click();
  await page.getByRole('tab', { name: 'Inspector' }).click();
  const lot = page.getByRole('combobox', { name: 'Lot' });
  await lot.click();
  await page.getByRole('option', { name: 'Alpha' }).click();
  await expect(lot).toHaveText('Alpha');
  await lot.click();
  await page.getByRole('option', { name: '—' }).click();
  await expect(lot).not.toHaveText('Alpha');
  await lot.click();
  await page.getByRole('option', { name: 'Alpha' }).click();
  await page.getByRole('button', { name: 'Format Table' }).click();
  await page.getByRole('tab', { name: 'Columns' }).click();
  await page.getByRole('button', { name: 'Lot', exact: true }).click();
  await page.getByLabel('Choices (one per line)').fill('Beta');
  await page.getByLabel('Show Lot').uncheck();
  await page.getByRole('button', { name: 'Apply changes' }).click();
  await page.getByRole('tab', { name: /Issues/ }).click();
  await page.getByText(/Invalid Lot/).click();
  await expect(page.getByText('Show Lot in Format Table to edit this value.')).toBeVisible();
  await expect(page.locator('[row-id="s5"] .ag-cell-focus')).toHaveAttribute('col-id', 'sampleId');
});

test('Issues focuses an offscreen required cell', async ({ page }) => {
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  const count = page.locator('#sample-count-input');
  await count.fill('');
  await expect(count).toHaveValue('');
  await count.fill('50');
  await count.press('Enter');
  await page.getByRole('button', { name: 'Format Table' }).click();
  await page.getByRole('tab', { name: 'Columns' }).click();
  await page.getByRole('button', { name: 'Add column' }).click();
  await page.getByRole('menuitem', { name: 'Data Entry' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Lot');
  await page.getByLabel('Mandatory').check();
  await page.getByRole('button', { name: 'Apply changes' }).click();
  await page.getByRole('tab', { name: /Issues/ }).click();
  await page.getByText('Row 55: Lot is required').click();
  await expect(page.locator('[row-index="54"] .ag-cell-focus')).toHaveText('Required');
});

test('format settings restore width and reopen on column selection without losing edits', async ({ page }) => {
  const handle = page.locator('.uv-resize-handle:visible');
  const settings = page.getByRole('complementary', { name: 'Table settings' });
  const width = () => settings.evaluate(el => el.clientWidth);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(handle).toHaveCSS('width', '1px');
  const height = (await settings.locator('.MuiTabs-root').boundingBox())!.height;
  await expect(page.getByText('Table preview', { exact: true }).locator('..')).toHaveCSS('height', `${height}px`);
  await handle.press('ArrowLeft');
  await expect.poll(width).toBeGreaterThan(356);
  const resized = await width();
  await button('Cancel').click();
  await expect(handle).toHaveCount(2);
  await handle.last().press('ArrowLeft');
  const dockWidth = () => handle.last().evaluate(el => el.nextElementSibling!.clientWidth);
  await expect.poll(dockWidth).toBeGreaterThan(320);
  const editorWidth = await dockWidth();
  await button('Format Table').click();
  await expect.poll(width).toBe(resized);
  await button('Cancel').click();
  await expect.poll(dockWidth).toBe(editorWidth);
  await button('Format Table').click();
  await page.getByLabel('Replicates per sample').fill('2');
  await button('Hide table settings').click();
  await expect(handle).toHaveCount(0);
  await page.getByRole('columnheader', { name: 'Concentration' }).click();
  await expect(settings.getByLabel('Name', { exact: true })).toHaveValue('Concentration');
  await expect.poll(width).toBe(resized);
  await page.getByRole('tab', { name: 'Table settings' }).click();
  await expect(page.getByLabel('Replicates per sample')).toHaveValue('2');
  await handle.dblclick();
  await expect.poll(width).toBe(356);
});
