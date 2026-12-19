import { expect, test } from '@playwright/test';

test.describe('Processing configuration E2E workflows', () => {
  test('equation authoring workflow: create with auto-focus, Insert popover, condition, Studio maximize/categories/live results, rename, save, undo/redo', async ({
    page,
  }) => {
    await page.goto('/');

    // Navigate to Post-Processing on default method DNA_Purity_260_280
    await page.getByRole('button', { name: /Post-Processing/ }).click();

    const varInput = page.getByLabel('Variable Name');
    const exprBox = page.getByRole('combobox', { name: 'Formula expression' });
    await expect(varInput).toHaveValue('Purity_260_280');

    // Verify baseline conditional badges in docked Preview (focused Current view, 7 Pass/Check badges, no duplicate heading)
    const previewTab = page.getByRole('tab', { name: 'Preview' });
    await previewTab.click();
    await expect(page.getByText('Equation Results Preview')).toHaveCount(0);
    const badgeRows = page.locator('table tbody tr').filter({ hasText: /\(Pass\)|\(Check\)/ });
    await expect(badgeRows).toHaveCount(7);

    // Rename Purity_260_280 -> Beta directly and save with Ctrl+S (preserving all 7 conditional badges)
    await varInput.fill('Beta');
    await page.keyboard.press('Control+s');
    await expect(varInput).toHaveValue('Beta');
    await expect(badgeRows).toHaveCount(7);

    // Blur input so global Ctrl+Z / Ctrl+Y triggers method history
    await page.getByRole('tab', { name: 'Formula' }).focus();
    await page.keyboard.press('Control+z');
    await expect(varInput).toHaveValue('Purity_260_280');
    await expect(badgeRows).toHaveCount(7);

    await page.keyboard.press('Control+y');
    await expect(varInput).toHaveValue('Beta');
    await expect(badgeRows).toHaveCount(7);

    // T01: Add Equation auto-focuses formula textarea immediately -> type "1+2", select "2", replace via Insert popover
    await page.getByRole('button', { name: 'Add Equation' }).click();
    await expect(varInput).toHaveValue(/Equation/);
    await expect(exprBox).toBeFocused();
    await page.keyboard.type('1+2');
    await expect(exprBox).toHaveValue('1+2');

    // Select "2" and replace with [Sample] via Insert popover
    await exprBox.evaluate((el: HTMLTextAreaElement) => {
      el.focus();
      el.setSelectionRange(2, 3);
    });
    await page.getByRole('button', { name: 'Insert', exact: true }).click();
    await page.getByLabel('Search variables').fill('Sample');
    await page.getByRole('button', { name: /\[Sample\]/ }).first().click();
    await expect(exprBox).toHaveValue('1+[Sample]');
    await expect(exprBox).toBeFocused();

    await exprBox.fill('Yval([Sample], 260)');

    // Configure Conditional formatting on the new equation
    await page.getByRole('tab', { name: 'Conditional' }).click();
    await page.getByLabel('Criterion', { exact: true }).fill('0.5');

    // Expand Equation Studio: inherits Conditional tab, independent search, category filter, maximize, continuous Live Results
    await page.getByRole('button', { name: 'Expand' }).click();
    const studioDialog = page.getByRole('dialog');
    await expect(studioDialog).toBeVisible();
    await expect(studioDialog.getByText(/Live Results/)).toBeVisible();

    const studioVarSearch = studioDialog.getByLabel('Search variables');
    const studioFnSearch = studioDialog.getByLabel('Search functions');
    await studioVarSearch.fill('Sample');
    await studioFnSearch.fill('Yval');
    await expect(studioVarSearch).toHaveValue('Sample');
    await expect(studioFnSearch).toHaveValue('Yval');

    // Filter function library by category
    await studioFnSearch.fill('');
    await studioDialog.getByRole('button', { name: 'Statistics', exact: true }).click();
    await expect(studioDialog.getByRole('button', { name: 'Mean', exact: true })).toBeVisible();

    // Maximize & Restore Equation Studio
    await studioDialog.getByRole('button', { name: 'Maximize Equation Studio' }).click();
    await expect(studioDialog.getByRole('button', { name: 'Restore Equation Studio' })).toBeVisible();
    await studioDialog.getByRole('button', { name: 'Restore Equation Studio' }).click();

    await studioDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(studioDialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Expand' })).toBeFocused();
  });

  test('error recovery workflow: isolated invalid drafts across equations & methods, blocked saves, jump & fix', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Post-Processing/ }).click();

    const varInput = page.getByLabel('Variable Name');
    const listbox = page.getByRole('listbox', { name: /Post-Processing pipeline steps/ });
    const options = listbox.getByRole('option');

    // Type reserved variable name in Eq1
    await varInput.fill('Quant.Concentration');
    await expect(page.getByRole('tab', { name: 'Issues (1)' })).toBeVisible();

    const openWorkspaces = page.getByRole('navigation', { name: 'Open workspaces' });
    const dnaTabBtn = openWorkspaces.getByRole('button', { name: /^DNA_Purity_260_280/ });
    const saveBlockedAlert = page.getByText('Save blocked. Review the Issues list.');

    // Ctrl+S, Save draft, and Save As must all explicitly block save while preserving the invalid draft (UI-704)
    await page.keyboard.press('Control+s');
    await expect(saveBlockedAlert).toBeVisible();
    await expect(varInput).toHaveValue('Quant.Concentration');
    await page.getByRole('button', { name: 'Save draft', exact: true }).click();
    await expect(saveBlockedAlert).toBeVisible();
    await expect(varInput).toHaveValue('Quant.Concentration');
    await page.getByRole('button', { name: 'Save As', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(saveBlockedAlert).toBeVisible();
    await expect(varInput).toHaveValue('Quant.Concentration');

    // Add Eq2 and edit its Variable Name -> Eq1's invalid draft MUST remain isolated and intact (UI-601/602)
    await page.getByRole('button', { name: 'Add Equation' }).click();
    await expect(options).toHaveCount(2);
    await expect(dnaTabBtn).toContainText('DNA_Purity_260_280');
    await varInput.fill('Beta');
    await page.getByRole('combobox', { name: 'Formula expression' }).fill('Yval([Sample], 260)');
    await expect(page.getByRole('tab', { name: 'Issues (1)' })).toBeVisible();

    // Verify method remains unsaved when attempting Save draft while Eq1 is still invalid
    await page.getByRole('button', { name: 'Save draft', exact: true }).click();
    await expect(saveBlockedAlert).toBeVisible();
    await expect(openWorkspaces.getByRole('button', { name: 'DNA_Purity_260_280 Unsaved changes' })).toBeVisible();

    // Switch to another open method tab (Protein_BCA_562 / 102) -> issues stay isolated per method (UI-603)
    await openWorkspaces.getByRole('button', { name: /^Protein_BCA_562/ }).click();
    await expect(page.getByRole('tab', { name: 'Issues (0)' })).toBeVisible();

    // Return to DNA_Purity_260_280 -> Eq1 invalid draft & issue are still preserved
    await dnaTabBtn.click();
    await expect(page.getByRole('tab', { name: 'Issues (1)' })).toBeVisible();
    await page.getByRole('tab', { name: 'Issues (1)' }).click();
    await page.getByText(/Quant\.Concentration/).first().click();

    // Validation jump focuses Eq1's Variable Name input with the preserved invalid draft
    await expect(varInput).toHaveValue('Quant.Concentration');
    await expect(varInput).toBeFocused();

    // Fix the invalid variable name -> Issues clear to 0, Ctrl+S actually persists & shows saved toast (UI-704)
    await varInput.fill('Purity_Fixed');
    await page.keyboard.press('Control+s');
    await expect(page.getByRole('tab', { name: 'Issues (0)' })).toBeVisible();
    await expect(page.getByText('Method "DNA_Purity_260_280" saved')).toBeVisible();
    await expect(openWorkspaces.getByRole('button', { name: 'DNA_Purity_260_280 Unsaved changes' })).toHaveCount(0);

    // T02: Syntax error jump switches sub-tab back to Formula and highlights error span
    const exprBox = page.getByRole('combobox', { name: 'Formula expression' });
    await exprBox.fill('1+');
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    await expect(exprBox).toBeFocused();
    await page.getByRole('tab', { name: 'Column' }).click();
    await page.getByRole('tab', { name: 'Issues (1)' }).click();
    await page.locator('button').filter({ hasText: /Jump to field/ }).first().click();
    await expect(exprBox).toBeVisible();
    await expect(exprBox).toBeFocused();
    await exprBox.fill('Yval([All], 260) / Yval([All], 280)');
    await expect(page.getByRole('tab', { name: 'Issues (0)' })).toBeVisible();

    // Disable Eq1, rename it to Disabled_Renamed, save, close tab, and reopen -> persisted name is restored (UI-701)
    await options.nth(0).locator('input[type="checkbox"]').uncheck();
    await varInput.fill('Disabled_Renamed');
    await page.keyboard.press('Control+s');
    await expect(page.getByText('Method "DNA_Purity_260_280" saved')).toBeVisible();
    await expect(openWorkspaces.getByRole('button', { name: 'DNA_Purity_260_280 Unsaved changes' })).toHaveCount(0);

    await openWorkspaces.getByRole('button', { name: 'Close DNA_Purity_260_280' }).click();
    await openWorkspaces.getByRole('button', { name: 'Methods', exact: true }).click();
    await page.locator('.ag-row').filter({ hasText: 'DNA_Purity_260_280' }).first().dblclick();
    await page.getByRole('button', { name: /Post-Processing/ }).click();
    await expect(varInput).toHaveValue('Disabled_Renamed');
  });

  test('reference spectrum workflow: single-select Ctrl lock, CSV import, multi-insert without duplication, and undo', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Pre-Processing Difference single-select Ctrl-click lock (UI-608)
    await page.getByRole('button', { name: /Pre-Processing/ }).click();
    await page.getByRole('button', { name: 'Add Step' }).click();
    await page.getByRole('menuitem', { name: /Difference/ }).click();
    await page.getByRole('button', { name: 'Browse' }).click();

    const refDialog = page.getByRole('dialog');
    await expect(refDialog).toBeVisible();
    await expect(refDialog.getByRole('button', { name: 'Import file' })).toBeVisible();
    const methanolRow = refDialog.locator('.ag-row').filter({ hasText: 'Methanol_HPLC_Solvent_Ref' }).first();
    await methanolRow.click();
    await expect(methanolRow).toHaveAttribute('aria-selected', 'true');
    await expect(refDialog.getByText('1 selected')).toBeVisible();
    const useBtn = refDialog.getByRole('button', { name: 'Use Spectrum' });
    await expect(useBtn).toBeEnabled();

    // Ctrl+click on selected single-row item must NOT leave grid unselected while button stays enabled
    await methanolRow.click({ modifiers: ['Control'] });
    await expect(methanolRow).toHaveAttribute('aria-selected', 'true');
    await expect(refDialog.getByText('1 selected')).toBeVisible();
    await expect(useBtn).toBeEnabled();
    await useBtn.click();
    await expect(refDialog).toHaveCount(0);

    // 2. Post-Processing Equation: import CSV, filter, insert, insert second spectrum without duplicating first, then Undo (UI-609)
    await page.getByRole('button', { name: /Post-Processing/ }).click();
    await page.getByRole('button', { name: 'Add Equation' }).click();
    const exprBox = page.getByRole('combobox', { name: 'Formula expression' });
    await exprBox.fill('');

    await page.getByRole('button', { name: 'Spectrum', exact: true }).click();
    await expect(refDialog).toBeVisible();

    const csvPayload = 'Wavelength (nm),Absorbance (A)\n250,0.50\n260,1.00\n270,0.50\n';
    await refDialog.locator('input[type="file"]').setInputFiles({
      name: 'ref_a.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvPayload, 'utf-8'),
    });

    await refDialog.getByLabel('Filter spectra').fill('ref_a.csv');
    const importedRow = refDialog.locator('.ag-row').filter({ hasText: 'ref_a.csv' }).first();
    await importedRow.locator('input[type="checkbox"]').check();
    await refDialog.getByRole('button', { name: /Insert Spectrum/ }).click();
    await expect(exprBox).toHaveValue('"ref_a.csv"');

    // Open again and insert a second spectrum: must NOT re-insert "ref_a.csv"
    await exprBox.fill('Yval("ref_a.csv", 260) - Yval(, 260)');
    await exprBox.evaluate((el: HTMLTextAreaElement) => {
      const pos = el.value.lastIndexOf(', 260)');
      el.focus();
      el.setSelectionRange(pos, pos);
    });
    await page.getByRole('button', { name: 'Spectrum', exact: true }).click();
    await expect(refDialog).toBeVisible();
    const secondRow = refDialog.locator('.ag-row').filter({ hasText: 'Methanol_HPLC_Solvent_Ref' }).first();
    await secondRow.locator('input[type="checkbox"]').check();
    await refDialog.getByRole('button', { name: /Insert Spectrum/ }).click();

    await expect(exprBox).toHaveValue('Yval("ref_a.csv", 260) - Yval("Methanol_HPLC_Solvent_Ref", 260)');
    await expect(page.getByText('ref_a.csv').first()).toBeVisible();
    await expect(page.getByText('Methanol_HPLC_Solvent_Ref').first()).toBeVisible();

    // Undo reverts the second insertion cleanly
    await page.getByRole('tab', { name: 'Formula' }).focus();
    await page.keyboard.press('Control+z');
    await expect(exprBox).toHaveValue('Yval("ref_a.csv", 260) - Yval(, 260)');
  });

  test('pipeline keyboard navigation, More menu Duplicate & dependency delete confirmation, focused preview, and Light/Dark x Standard/Compact', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Post-Processing/ }).click();

    const listbox = page.getByRole('listbox', { name: /Post-Processing pipeline steps/ });
    const options = listbox.getByRole('option');
    await expect(options).toHaveCount(1);

    // PL-02: Duplicate via More menu creates a non-conflicting copy and selects it
    await options.nth(0).getByRole('button', { name: /More actions/ }).click();
    await page.getByRole('menuitem', { name: 'Duplicate' }).click();
    await expect(options).toHaveCount(2);
    await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: 'Issues (0)' })).toBeVisible();

    // Make step 2 reference step 1 so deleting step 1 triggers dependency confirmation dialog
    const exprBox = page.getByRole('combobox', { name: 'Formula expression' });
    await exprBox.fill('[Purity_260_280] * 2');

    // Add a 3rd equation for keyboard nav & T06 preview scope verification
    await page.getByRole('button', { name: 'Add Equation' }).click();
    await expect(options).toHaveCount(3);
    await exprBox.fill('10');

    // T03: Click step 2, ArrowUp -> step 1 selected AND focused, Enter moves focus into Step Parameters
    await options.nth(1).click();
    await options.nth(1).focus();
    await page.keyboard.press('ArrowUp');
    await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
    await expect(options.nth(0)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
    await expect(options.nth(0)).not.toBeFocused();

    // Re-focus step 1 -> End selects & focuses step 3; Home selects & focuses step 1
    await options.nth(0).focus();
    await page.keyboard.press('End');
    await expect(options.nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(options.nth(2)).toBeFocused();

    await page.keyboard.press('Home');
    await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
    await expect(options.nth(0)).toBeFocused();

    // T06: Focused preview shows only active equation column by default; All results shows all; Up to Step persists
    await page.getByRole('tab', { name: 'Preview' }).click();
    await options.nth(1).click();
    await expect(page.getByRole('tab', { name: 'Current', exact: true })).toBeVisible();
    await expect(page.locator('table thead th')).toHaveCount(2); // Sample ID + current equation column only
    await page.getByRole('tab', { name: /All results/ }).click();
    await expect(page.locator('table thead th')).toHaveCount(4); // Sample ID + 3 equations
    await page.getByRole('button', { name: 'Up to Step', exact: true }).click();
    await expect(page.locator('table thead th')).toHaveCount(3); // Sample ID + Eq1 + Eq2

    // Deleting step 1 with downstream dependent opens confirmation dialog; Cancel preserves it
    await options.nth(0).getByRole('button', { name: /More actions/ }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const confirmDialog = page.getByRole('dialog');
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog.getByText('Delete Referenced Equation')).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(options).toHaveCount(3);

    // Light/Dark x Standard/Compact basic regression (UI-611)
    for (const toggleName of ['Switch to compact density', 'Switch to dark theme', 'Switch to standard density', 'Switch to light theme']) {
      await page.getByRole('button', { name: toggleName, exact: true }).click();
      await expect(page.getByLabel('Variable Name')).toBeVisible();
    }
  });

  test('T05: Equation Studio isolated shadow draft (Cancel preserves inline edits, Esc dirty guard, Apply atomic single Undo, shortcut isolation)', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Post-Processing/ }).click();

    const listbox = page.getByRole('listbox', { name: /Post-Processing pipeline steps/ });
    const options = listbox.getByRole('option');
    const varInput = page.getByLabel('Variable Name');
    const exprBox = page.getByRole('combobox', { name: 'Formula expression' });

    // Create a downstream equation referencing Purity_260_280
    await page.getByRole('button', { name: 'Add Equation' }).click();
    await expect(options).toHaveCount(2);
    await exprBox.fill('[Purity_260_280] * 2');

    // Return to Eq1 and make an unsaved inline edit before opening Studio
    await options.nth(0).click();
    const inlineEditedExpr = 'Yval([All], 260) / Yval([All], 280) + 0.01';
    await exprBox.fill(inlineEditedExpr);
    await expect(exprBox).toHaveValue(inlineEditedExpr);

    // Open Equation Studio
    await page.getByRole('button', { name: 'Expand' }).click();
    const studioDialog = page.getByRole('dialog');
    await expect(studioDialog).toBeVisible();

    // Outer Ctrl+S and F5 shortcuts must be blocked while Studio is open
    await page.keyboard.press('Control+s');
    await page.keyboard.press('F5');
    await expect(page.getByText('Method "DNA_Purity_260_280" saved')).toHaveCount(0);
    await expect(page.getByText(/Running "DNA_Purity_260_280"/)).toHaveCount(0);

    // Edit variable name, precision, and formula in Studio shadow draft
    const studioVarInput = studioDialog.getByLabel('Variable Name');
    await studioVarInput.fill('Purity_Studio');
    await expect(studioDialog.getByText(/Will update \d+ reference\(s\) on Apply/)).toBeVisible();
    await expect(studioDialog.getByText(/Downstream Impact \(1\)/)).toBeVisible();

    // Pressing Escape when dirty shows discard confirmation; Keep editing preserves Studio draft
    await page.keyboard.press('Escape');
    const discardDialog = page.getByRole('dialog', { name: 'Discard Equation Studio changes?' });
    await expect(discardDialog).toBeVisible();
    await discardDialog.getByRole('button', { name: 'Keep editing' }).click();
    await expect(discardDialog).toHaveCount(0);
    await expect(studioVarInput).toHaveValue('Purity_Studio');

    // Clicking Cancel discards Studio edits while preserving prior inline edit
    await studioDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(studioDialog).toHaveCount(0);
    await expect(varInput).toHaveValue('Purity_260_280');
    await expect(exprBox).toHaveValue(inlineEditedExpr);

    // Re-open Studio, rename + adjust decimal places, and Apply atomically
    await page.getByRole('button', { name: 'Expand' }).click();
    await expect(studioDialog).toBeVisible();
    await studioDialog.getByLabel('Variable Name').fill('Purity_Studio');
    await studioDialog.getByRole('combobox', { name: 'Decimal Places' }).click();
    await page.getByRole('option', { name: '3', exact: true }).click();
    await studioDialog.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(studioDialog).toHaveCount(0);

    // Main workbench updates immediately without auto-saving the method
    await expect(varInput).toHaveValue('Purity_Studio');
    const openWorkspaces = page.getByRole('navigation', { name: 'Open workspaces' });
    await expect(openWorkspaces.getByRole('button', { name: 'DNA_Purity_260_280 Unsaved changes' })).toBeVisible();

    // Downstream Eq2 formula cascaded to [Purity_Studio] * 2
    await options.nth(1).click();
    await expect(exprBox).toHaveValue('[Purity_Studio] * 2');

    // Single Undo reverts the entire Studio Apply transaction back to pre-Studio inline state
    await page.getByRole('tab', { name: 'Formula' }).focus();
    await page.keyboard.press('Control+z');
    await expect(exprBox).toHaveValue('[Purity_260_280] * 2');
    await options.nth(0).click();
    await expect(varInput).toHaveValue('Purity_260_280');
    await expect(exprBox).toHaveValue(inlineEditedExpr);
  });

  test('T09 & PV-01: read-only Studio Esc exit, PeakTable row click chart highlight, and ConvertX unit summary', async ({
    page,
  }) => {
    await page.goto('/');

    // T09: Open read-only approved method Protein_BCA_562 -> open Studio -> verify Close only & Esc exit
    const openWorkspaces = page.getByRole('navigation', { name: 'Open workspaces' });
    await openWorkspaces.getByRole('button', { name: /^Protein_BCA_562/ }).click();
    await page.getByRole('button', { name: /Processing/ }).click();
    await page.getByRole('button', { name: 'Expand' }).click();

    const studioDialog = page.getByRole('dialog');
    await expect(studioDialog).toBeVisible();
    await expect(studioDialog.getByText('Read-only method')).toBeVisible();
    await expect(studioDialog.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
    await expect(studioDialog.getByRole('button', { name: 'Apply', exact: true })).toHaveCount(0);

    // Search works in read-only mode, Esc exits cleanly and restores focus to Expand
    await studioDialog.getByLabel('Search variables').fill('Sample');
    await page.keyboard.press('Escape');
    await expect(studioDialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Expand' })).toBeFocused();

    // PV-01: Open Scan method Pharma_API_UVScan to test PeakTable row-click highlight in Preview
    await openWorkspaces.getByRole('button', { name: 'Methods', exact: true }).click();
    await page.locator('.ag-row').filter({ hasText: 'Pharma_API_UVScan' }).first().dblclick();
    await page.getByRole('button', { name: /Processing/ }).click();
    await page.getByRole('tab', { name: 'Preview' }).click();

    const peakTable = page.getByRole('table', { name: 'Detected peak features' });
    await expect(peakTable).toBeVisible();
    const firstPeakRow = peakTable.locator('tbody tr').first();
    await firstPeakRow.click();
    await expect(firstPeakRow).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('button', { name: 'Clear', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(firstPeakRow).toHaveAttribute('aria-selected', 'false');

    // Create a blank Scan method and add ConvertX to verify incompatible unit overlay suppression summary
    await openWorkspaces.getByRole('button', { name: 'Methods', exact: true }).click();
    await page.getByRole('button', { name: 'New Method' }).click();
    const newDialog = page.getByRole('dialog');
    await newDialog.getByRole('button', { name: /Full-Spectrum Scan/ }).click();
    await newDialog.getByRole('button', { name: 'Create Method' }).click();

    await page.getByRole('button', { name: /Processing/ }).click();
    await page.getByRole('button', { name: 'Add Step' }).click();
    await page.getByRole('menuitem', { name: /Convert X/ }).click();
    await page.getByRole('tab', { name: 'Preview' }).click();
    await expect(page.getByText(/raw overlay hidden/i)).toBeVisible();
  });
});
