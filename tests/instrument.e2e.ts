import { expect, test, type Page } from '@playwright/test';

async function openAccessory(page: Page, name: string) {
  const tab = page.getByRole('tab', { name, exact: true });
  if (await tab.isVisible()) {
    await tab.click();
    return;
  }
  await page
    .getByRole('button', { name: /^(Accessories \(\d+\)|Peltier|Cell Changer|Autosampler|Sipper|Stirrer)$/ })
    .click();
  await page.getByRole('menuitem', { name, exact: true }).click();
}

test.describe('Instrument Control Workspace E2E', () => {
  test('fleet registration, selection isolation, and switch confirmation', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/#/instrument');
    await expect(page.getByRole('heading', { name: 'Instrument Control' })).toBeVisible();
    await expect(page.getByText('Attached Accessories')).toBeVisible();

    // Register a new simulator with accessories
    await page.getByRole('button', { name: 'Add Instrument' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add Instrument' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Simulator' }).click();
    await dialog.getByPlaceholder('e.g., Lambda 365+ · Bench B').fill('Lambda 365+ · QA Sim');
    await dialog.getByRole('button', { name: 'Test Connection' }).click();
    await expect(dialog.getByText(/Verified · SIM-/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Add Instrument' }).click();
    await expect(dialog).toBeHidden();

    // Selecting a disconnected instrument hides connected-only top commands (P1-05)
    await page.getByRole('button', { name: /Lambda 35 Peak · QC-2/ }).click();
    await expect(page.getByText('5 + 1 Cell Changer').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run Self-Check' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Manual Control', exact: true })).toBeDisabled();

    // Switching while connected requires confirmation (P2-02)
    await page.getByRole('button', { name: 'Switch Instrument', exact: true }).click();
    const switchDialog = page.getByRole('dialog', { name: 'Switch Instrument?' });
    await expect(switchDialog).toBeVisible();
    await switchDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(switchDialog).toBeHidden();

    // Fleet view lists the newly registered instrument
    await page.getByRole('button', { name: /All Instruments/ }).click();
    await expect(page.getByText('Lambda 365+ · QA Sim').first()).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('manual control validation, top-bar Align round-trip, and draft preservation', async ({ page }) => {
    await page.goto('/#/instrument');
    await page.getByRole('tab', { name: 'Manual Control', exact: true }).click();
    await expect(page.getByText('Optical Settings')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled();

    // Empty wavelength shows Required and disables Apply; Reset restores 260
    const wlInput = page.getByLabel('Wavelength');
    await wlInput.fill('');
    await expect(page.getByText('Required')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(wlInput).toHaveValue('260');

    // Top-bar Align toggles ON (0 nm) and OFF (restores 260 nm) cleanly (R7 P1-02)
    const topAlign = page.getByRole('switch', { name: 'Align', exact: true });
    await topAlign.click();
    await expect(wlInput).toHaveValue('0');
    await topAlign.click();
    await expect(wlInput).toHaveValue('260');

    // Unsaved Manual Control changes disable top-bar Align (R8 P2-01), prompt before tab switch,
    // survive Audit Trail round-trip, and survive right-click + Esc on another instrument
    await wlInput.fill('399');
    await expect(page.getByText('Modified')).toBeVisible();
    await expect(topAlign).toBeDisabled();

    await page.getByRole('tab', { name: 'Overview', exact: true }).click();
    const unsavedDialog = page.getByRole('dialog', { name: 'Unsaved Manual Changes' });
    await expect(unsavedDialog).toBeVisible();
    await unsavedDialog.getByRole('button', { name: 'Stay', exact: true }).click();
    await expect(unsavedDialog).toBeHidden();

    await page.getByRole('link', { name: 'Audit Trail', exact: true }).click();
    await expect(page.locator('#doc-tab-\\/audit-trail')).toBeVisible();
    await page.getByRole('link', { name: 'Instrument', exact: true }).click();
    await expect(page.locator('#doc-tab-\\/instrument')).toBeVisible();
    await expect(page.getByLabel('Wavelength')).toHaveValue('399');
    await expect(page.getByText('Modified')).toBeVisible();

    await page.getByRole('button', { name: /Lambda 35 Peak · QC-2/ }).click({ button: 'right' });
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Wavelength')).toHaveValue('399');
    await expect(page.getByText('Modified')).toBeVisible();

    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(page.getByText('Manual control settings applied')).toBeVisible();
  });

  test('system self-check records audit entry once even when closed with Esc', async ({ page }) => {
    await page.goto('/#/instrument');
    await page.getByRole('button', { name: 'Run Self-Check' }).click();
    const scDialog = page.getByRole('dialog', { name: /System Self-Check/ });
    await expect(scDialog).toBeVisible();
    await expect(scDialog.getByText('Simulated', { exact: true })).toBeVisible();
    await expect(scDialog.getByText(/L365P-2026-0041/)).toBeVisible();
    await expect(scDialog.getByText(/Simulated self-check passed/)).toBeVisible({ timeout: 5000 });
    await page.keyboard.press('Escape');
    await expect(scDialog).toBeHidden();

    await page.getByRole('link', { name: 'Audit Trail', exact: true }).click();
    await expect(page.getByText('System Self-Check (Simulated)')).toHaveCount(1);
  });

  test('accessory controls (Peltier, Autosampler, Sipper, Stirrer) and theme/density toggles', async ({
    page,
  }) => {
    await page.goto('/#/instrument');

    await openAccessory(page, 'Peltier');
    await expect(page.getByText('Temperature Setpoint')).toBeVisible();
    await page.getByRole('button', { name: 'Peltier On' }).click();
    await expect(page.getByRole('button', { name: 'Peltier Off' })).toBeVisible();

    await openAccessory(page, 'Autosampler');
    await expect(page.getByText('Tray Layout')).toBeVisible();
    await page.getByRole('tab', { name: 'Goto Position', exact: true }).click();
    await page.getByRole('button', { name: '5', exact: true }).click();
    await expect(page.getByText('Active: Pos 5')).toBeVisible();
    await page.getByRole('tab', { name: 'Set Depth', exact: true }).click();
    await page.getByRole('button', { name: 'Apply Depth', exact: true }).click();
    await expect(page.getByText(/Probe depth set to/)).toBeVisible();

    await openAccessory(page, 'Sipper');
    await page.getByRole('button', { name: 'Fill', exact: true }).click();
    await expect(page.getByText('Sipper sample fill completed')).toBeVisible();

    await openAccessory(page, 'Stirrer');
    await page.getByRole('button', { name: 'High', exact: true }).click();
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(page.getByText('Active: High')).toBeVisible();

    await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    await page.getByRole('button', { name: 'Switch to compact density' }).click();
    await expect(page.getByRole('button', { name: 'Switch to standard density' })).toBeVisible();
  });

  test('Cell Changer calibration and two-stage IPV save with electronic signature', async ({ page }) => {
    await page.goto('/#/instrument');

    // Cell Changer calibration + ES directly from /instrument
    await openAccessory(page, 'Cell Changer');
    await page.getByRole('button', { name: 'Cell 3', exact: true }).click();
    await expect(page.getByText('Active: Cell 3')).toBeVisible();
    await page.getByRole('tab', { name: 'Calibration' }).click();
    await page.getByRole('button', { name: 'Start Scan' }).click();
    await expect(page.getByText('6 peaks detected')).toBeVisible();
    await page.getByRole('button', { name: 'Save Calibration (ES)' }).click();
    const calSignDialog = page.getByRole('dialog');
    await expect(
      calSignDialog.getByText(/ES Electronic Signature · Save Cell Changer Calibration/)
    ).toBeVisible();
    await expect(calSignDialog.getByRole('textbox', { name: 'Password' })).toHaveValue('');
    await calSignDialog.getByRole('textbox', { name: 'Password' }).fill('lab-es-2026');
    await calSignDialog.getByRole('button', { name: 'Verify & Sign' }).click();
    await expect(page.getByText('Cell Changer calibration saved')).toBeVisible();

    // Two-stage IPV: Clear Default persists after save (R9 P2-03), Perform -> Cancel ES -> Overview shows Pending Signature (R9 P2-01) -> Reopen & Save Results (ES) (R8 P1-02)
    await page.getByRole('tab', { name: 'Overview', exact: true }).click();
    await page.getByRole('button', { name: 'IPV Settings', exact: true }).click();
    const ipvDialog = page.getByRole('dialog', { name: /Instrument Performance Verification/ });
    await expect(ipvDialog).toBeVisible();
    await ipvDialog.getByRole('button', { name: 'Clear Default', exact: true }).click();
    await expect(ipvDialog.getByRole('button', { name: 'Set Default', exact: true })).toBeVisible();

    await ipvDialog.getByRole('button', { name: 'Perform', exact: true }).click();
    await expect(ipvDialog.getByText(/Pending Signature/)).toBeVisible();
    await ipvDialog.getByRole('button', { name: 'Save Results (ES)', exact: true }).click();
    await expect(ipvDialog).toBeHidden();

    // Cancel ES and verify Overview shows Pending Signature & reopening IPV Settings restores result
    const firstSignDialog = page.getByRole('dialog');
    await expect(firstSignDialog.getByText(/ES Electronic Signature · Save IPV Results/)).toBeVisible();
    await firstSignDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(firstSignDialog).toBeHidden();
    await expect(page.getByText('Pending Signature').first()).toBeVisible();

    await page.getByRole('button', { name: 'IPV Settings', exact: true }).click();
    await expect(ipvDialog.getByText(/Pending Signature/)).toBeVisible();
    await ipvDialog.getByRole('button', { name: 'Save Results (ES)', exact: true }).click();
    await expect(ipvDialog).toBeHidden();

    const ipvSignDialog = page.getByRole('dialog');
    await expect(ipvSignDialog.getByText(/ES Electronic Signature · Save IPV Results/)).toBeVisible();
    await expect(ipvSignDialog.getByRole('textbox', { name: 'Password' })).toHaveValue('');
    await ipvSignDialog.getByRole('textbox', { name: 'Password' }).fill('lab-es-2026');
    await ipvSignDialog.getByRole('button', { name: 'Verify & Sign' }).click();
    await expect(page.getByText(/results saved/)).toBeVisible();

    // Reopen IPV Settings and verify Clear Default was NOT silently reverted by Save Results
    await page.getByRole('button', { name: 'IPV Settings', exact: true }).click();
    await expect(ipvDialog.getByRole('button', { name: 'Set Default', exact: true })).toBeVisible();
    await ipvDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  });

  test('Close All preserves all workspaces when Methods has a blocking format draft (R7 P2-02)', async ({
    page,
  }) => {
    await page.goto('/#/methods');
    await page.getByRole('button', { name: /Sample Info/ }).click();
    await page.getByRole('button', { name: 'Format Table' }).click();
    await page.getByLabel('Replicates per sample').fill('3');

    await page.getByRole('link', { name: 'Audit Trail', exact: true }).click();
    await expect(page.locator('#doc-tab-\\/audit-trail')).toBeVisible();
    await page.getByRole('link', { name: 'Instrument', exact: true }).click();
    await expect(page.locator('#doc-tab-\\/instrument')).toBeVisible();

    await page.locator('#doc-tab-\\/instrument').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Close All', exact: true }).click();

    await expect(page.getByText('Apply or cancel table changes before closing')).toBeVisible();
    await expect(page.locator('#doc-tab-\\/instrument')).toBeVisible();
    await expect(page.locator('#doc-tab-\\/audit-trail')).toBeVisible();
  });

  test('cold start on Methods enables AutoZero immediately without visiting Instrument (R8 P2-02)', async ({
    page,
  }) => {
    await page.goto('/#/methods');
    const autoZeroBtn = page.getByRole('button', { name: 'AutoZero', exact: true });
    await expect(autoZeroBtn).toBeEnabled();
    await autoZeroBtn.click();
    await expect(page.getByText('AutoZero completed')).toBeVisible();
  });
});
