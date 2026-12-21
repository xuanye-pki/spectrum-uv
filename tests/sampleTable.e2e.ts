import { expect, test } from '@playwright/test';

async function dispatchGridPaste(page: import('@playwright/test').Page, text: string) {
  await page.evaluate((payload) => {
    const active = (document.activeElement as HTMLElement | null) ?? document.querySelector('.wb-grid');
    if (!active) throw new Error('No paste target found');
    const dt = new DataTransfer();
    dt.setData('text/plain', payload);
    const event = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData: dt,
    });
    active.dispatchEvent(event);
  }, text);
}

test.describe('Sample table clipboard paste and ES Data Protection', () => {
  test.beforeEach(async ({ page }) => {
    page.on('pageerror', (error) => {
      throw error;
    });
    await page.goto('/');
    await expect(page).toHaveTitle(/Spectrum UV/);
    await page.getByText('Sample Info', { exact: true }).first().click();
    await expect(page.locator('#sample-count-input')).toBeVisible();
  });

  test('keyboard paste (TSV) updates visible columns, validates cells, appends overflow rows, and undoes in one step', async ({
    page,
  }) => {
    // Focus Sample_1 (row-index 4, col sampleId) — triggers singleClickEdit, verifying multi-cell paste intercepts cleanly
    const startCell = page.locator('[row-id="s5"] [col-id="sampleId"]');
    await startCell.click();

    // Visible columns on ScanningQuant: sampleId, type, description, concentration, cell, status, comments
    const tsv = [
      'Excel_A\tSample\tBuffer A\t12.5\t5\tIgnoredStatus\tRow 1 note',
      'Excel_B\tControl\tQC Mid\tnot_a_number\t6\tIgnoredStatus\tRow 2 note',
      'Excel_C\tSample\tQC High\t75.0\t7\tIgnoredStatus\tRow 3 note',
      'Excel_New\tSample\tAppended\t33.5\t8\tIgnoredStatus\tNew row note',
    ].join('\r\n') + '\r\n';

    await dispatchGridPaste(page, tsv);

    await expect(page.locator('[row-id="s5"] [col-id="sampleId"]')).toHaveText('Excel_A');
    await expect(page.locator('[row-id="s5"] [col-id="concentration"]')).toHaveText('12.5');
    await expect(page.locator('[row-id="s6"] [col-id="sampleId"]')).toHaveText('Excel_B');
    // Invalid concentration on row 6 ('not_a_number') is skipped; as a Control row, empty concentration renders 'Required'
    await expect(page.locator('[row-id="s6"] [col-id="concentration"]')).toHaveText('Required');
    await expect(page.locator('[row-id="s7"] [col-id="sampleId"]')).toHaveText('Excel_C');
    await expect(page.locator('.ag-row[row-index="7"] [col-id="sampleId"]')).toHaveText('Excel_New');
    await expect(page.locator('.ag-row[row-index="7"] [col-id="concentration"]')).toHaveText('33.5');
    // Toast reports pasted count and invalid cell skipped
    await expect(page.getByText(/Pasted \d+ cells across 4 rows; skipped 1 invalid/)).toBeVisible();

    // Single Undo reverts all 4 rows (including removing the appended 8th row)
    await page.getByRole('heading', { name: 'Sample Info' }).click();
    await page.keyboard.press('Control+z');
    await expect(page.locator('[row-id="s5"] [col-id="sampleId"]')).toHaveText('Sample_1');
    await expect(page.locator('[row-id="s6"] [col-id="sampleId"]')).toHaveText('Sample_2');
    await expect(page.locator('[row-id="s7"] [col-id="sampleId"]')).toHaveText('Control_QC');
    await expect(page.locator('.ag-row[row-index="7"]')).toHaveCount(0);

    // Single Redo restores the entire pasted block
    await page.keyboard.press('Control+y');
    await expect(page.locator('[row-id="s5"] [col-id="sampleId"]')).toHaveText('Excel_A');
    await expect(page.locator('.ag-row[row-index="7"] [col-id="sampleId"]')).toHaveText('Excel_New');
  });

  test('Paste Excel button reads real clipboard CSV with headers and preserves single Undo', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const csv = [
      'Sample ID,Type,Concentration,Comments',
      'CSV_Sample_1,Sample,14.2,"Lot A, verified"',
      'CSV_Control_1,Control,50.0,"Lot B, QC"',
    ].join('\n');

    await page.evaluate((text) => navigator.clipboard.writeText(text), csv);
    await page.getByRole('button', { name: 'Paste Excel' }).click();

    await expect(page.locator('.ag-row[row-index="7"] [col-id="sampleId"]')).toHaveText('CSV_Sample_1');
    await expect(page.locator('.ag-row[row-index="7"] [col-id="concentration"]')).toHaveText('14.2');
    await expect(page.locator('.ag-row[row-index="8"] [col-id="sampleId"]')).toHaveText('CSV_Control_1');
    await expect(page.locator('.ag-row[row-index="8"] [col-id="type"]')).toHaveText('Control');

    await page.locator('.ag-body-horizontal-scroll-viewport').evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
    });
    await expect(page.locator('.ag-row[row-index="7"] [col-id="comments"]')).toHaveText('Lot A, verified');

    // Single Undo removes both pasted CSV rows
    await page.getByRole('heading', { name: 'Sample Info' }).click();
    await page.keyboard.press('Control+z');
    await expect(page.locator('.ag-row[row-index="7"]')).toHaveCount(0);
  });

  test('ES Data Protection gates single edit and batch paste with ESignDialog, Audit Trail, and Light/Dark x Standard/Compact checks', async ({
    page,
  }, info) => {
    // Configure a Data Protection column "Batch"
    await page.getByRole('button', { name: 'Format Table' }).click();
    await page.getByRole('tab', { name: 'Columns' }).click();
    await page.getByRole('button', { name: 'Add column' }).click();
    await page.getByRole('menuitem', { name: 'Data Entry' }).click();
    const settings = page.getByRole('complementary', { name: 'Table settings' });
    await settings.getByLabel('Name', { exact: true }).fill('Batch');
    await settings.getByLabel('Data protection').check();
    await page.getByRole('button', { name: 'Apply changes' }).click();

    // Scroll to the newly added protected column
    await page.locator('.ag-body-horizontal-scroll-viewport').evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
    });
    const batchHeader = page.getByRole('columnheader', { name: /Batch/ });
    await expect(batchHeader).toBeVisible();
    await expect(batchHeader).toHaveClass(/wb-protected-column/);

    const batchColId = await batchHeader.getAttribute('col-id');
    expect(batchColId).toBeTruthy();

    const row0Batch = page.locator(`[row-id="s1"] [col-id="${batchColId}"]`);
    await expect(row0Batch).toHaveClass(/wb-protected-cell/);

    // 1. Single-cell edit -> Cancel keeps original value and writes no audit entry
    await row0Batch.click();
    await page.keyboard.type('B-100');
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(/ES Electronic Signature · Edit protected data/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row0Batch).toHaveText('—');

    // 2. Single-cell edit -> Verify & Sign across Light/Dark & Standard/Compact inspection, commits & logs Audit Trail
    await row0Batch.click();
    await page.keyboard.type('B-101');
    await page.keyboard.press('Enter');
    await expect(dialog.getByText(/ES Electronic Signature · Edit protected data/)).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Password' }).fill('lab-es-2026');
    await dialog.getByLabel('Signature Reason / Audit Comment').fill('Batch ID verified per SOP-042');
    await page.screenshot({ path: info.outputPath('esign-light-standard.png'), animations: 'disabled' });
    await dialog.getByRole('button', { name: 'Verify & Sign' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row0Batch).toHaveText('B-101');

    // Verify Audit Trail dialog contains the signed EDIT_SAMPLE record
    await page.getByRole('button', { name: /Audit/ }).click();
    const auditDialog = page.getByRole('dialog');
    await expect(auditDialog.getByText('Method Audit Trail (ES)')).toBeVisible();
    await expect(auditDialog.getByText(/EDIT_SAMPLE · DNA_Purity_260_280/)).toBeVisible();
    await expect(auditDialog.getByText(/Batch ID verified per SOP-042/)).toBeVisible();
    await expect(auditDialog.getByText('supervisor_lab01').first()).toBeVisible();
    await auditDialog.getByRole('button', { name: 'Close', exact: true }).last().click();

    // 3. Batch paste touching protected column -> Cancel keeps original values; Verify & Sign commits with single Undo
    const row1Batch = page.locator(`[row-id="s2"] [col-id="${batchColId}"]`);
    const row2Batch = page.locator(`[row-id="s3"] [col-id="${batchColId}"]`);
    await row1Batch.click();
    await dispatchGridPaste(page, 'B-201\r\nB-202\r\n');
    await expect(dialog.getByText(/Paste updates 2 protected cells in Batch/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(row1Batch).toHaveText('—');
    await expect(row2Batch).toHaveText('—');

    await row1Batch.click();
    await dispatchGridPaste(page, 'B-201\r\nB-202\r\n');
    await expect(dialog.getByText(/Paste updates 2 protected cells in Batch/)).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Password' }).fill('lab-es-2026');
    await dialog.getByLabel('Signature Reason / Audit Comment').fill('Batch paste approved');
    await dialog.getByRole('button', { name: 'Verify & Sign' }).click();
    await expect(row1Batch).toHaveText('B-201');
    await expect(row2Batch).toHaveText('B-202');

    // Visual check across Light/Dark & Standard/Compact densities with protected cells visible
    for (const mode of ['LightStandard', 'LightCompact', 'DarkCompact', 'DarkStandard']) {
      if (mode === 'DarkCompact') await page.getByLabel('Switch to dark theme').click();
      if (mode === 'LightCompact' || mode === 'DarkStandard') {
        await page
          .getByRole('button', { name: mode === 'LightCompact' ? 'Switch to compact density' : 'Switch to standard density' })
          .click();
      }
      await page.screenshot({ path: info.outputPath(`table-${mode}.png`), animations: 'disabled' });
    }

    // Verify ESignDialog styling in Dark Compact mode as well
    await page.getByRole('button', { name: 'Switch to compact density' }).click();
    await row1Batch.click();
    await dispatchGridPaste(page, 'B-301\r\n');
    await expect(dialog.getByText(/ES Electronic Signature · Edit protected data/)).toBeVisible();
    await page.screenshot({ path: info.outputPath('esign-dark-compact.png'), animations: 'disabled' });
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(row1Batch).toHaveText('B-201');

    // Single Undo reverts both pasted protected cells atomically
    await page.getByRole('heading', { name: 'Sample Info' }).click();
    await page.keyboard.press('Control+z');
    await expect(row1Batch).toHaveText('—');
    await expect(row2Batch).toHaveText('—');
    await expect(row0Batch).toHaveText('B-101');
  });
});
