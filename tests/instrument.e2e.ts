import { expect, test } from '@playwright/test';

test.describe('Instrument Control Workspace E2E', () => {
  test('manages fleet registration with accessories, manual control, self-check, and accessory panels', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/#/instrument');
    await expect(page.getByRole('heading', { name: 'Instrument Control' })).toBeVisible();
    await expect(page.getByText('Attached Accessories')).toBeVisible();

    // Open Add Instrument dialog, configure a simulator with accessories, test connection, and save
    await page.getByRole('button', { name: 'Add Instrument' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add Instrument' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Simulator' }).click();
    await dialog.getByPlaceholder('e.g., Lambda 365+ · Bench B').fill('Lambda 365+ · QA Sim');
    await dialog.getByRole('button', { name: 'Test Connection' }).click();
    await expect(dialog.getByText(/Verified · SIM-/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Add Instrument' }).click();
    await expect(dialog).toBeHidden();

    // Clicking a disconnected instrument in the left list switches center canvas and hides connected-only top commands (P1-05)
    await page.getByRole('button', { name: /Lambda 35 Peak · QC-2/ }).click();
    await expect(page.getByText('5 + 1 Cell Changer').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run Self-Check' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Manual Control', exact: true })).toBeDisabled();

    // Switching to another instrument while connected requires confirmation (P2-02)
    await page.getByRole('button', { name: 'Switch Instrument', exact: true }).click();
    const switchDialog = page.getByRole('dialog', { name: 'Switch Instrument?' });
    await expect(switchDialog).toBeVisible();
    await switchDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(switchDialog).toBeHidden();

    // Switch back to connected Lambda 365+ · Bench A
    await page.getByRole('button', { name: /Lambda 365\+ · Bench A/ }).click();
    await expect(page.getByText('6 + 1 Cell Changer').first()).toBeVisible();

    // Switch to All Instruments fleet view and verify new card with accessories
    await page.getByRole('button', { name: /All Instruments/ }).click();
    await expect(page.getByText('Lambda 365+ · QA Sim').first()).toBeVisible();

    // Return to connected instrument and verify Manual Control validation + Modified/Reset + Apply (P1-02, P2-05)
    await page.getByRole('button', { name: /Lambda 365\+ · Bench A/ }).first().click();
    await page.getByRole('tab', { name: 'Manual Control', exact: true }).click();
    await expect(page.getByText('Optical Settings')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled();

    const wlInput = page.getByLabel('Wavelength');
    await wlInput.fill('');
    await expect(page.getByText('Required')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(wlInput).toHaveValue('260');

    await page.getByRole('switch', { name: 'Alignment Mode (0 nm)' }).click();
    await expect(page.getByText('Modified')).toBeVisible();

    // Unsaved Manual Control changes prompt before switching tab (P2-04)
    await page.getByRole('tab', { name: 'Overview', exact: true }).click();
    const unsavedDialog = page.getByRole('dialog', { name: 'Unsaved Manual Changes' });
    await expect(unsavedDialog).toBeVisible();
    await unsavedDialog.getByRole('button', { name: 'Stay', exact: true }).click();
    await expect(unsavedDialog).toBeHidden();

    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(page.getByText('Manual control settings applied')).toBeVisible();

    // Run System Self-Check and verify Esc close still records result once (P1-01, P1-02, P1-05)
    await page.getByRole('button', { name: 'Run Self-Check' }).click();
    const scDialog = page.getByRole('dialog', { name: /System Self-Check/ });
    await expect(scDialog).toBeVisible();
    await expect(scDialog.getByText('Simulated', { exact: true })).toBeVisible();
    await expect(scDialog.getByText(/L365P-2026-0041/)).toBeVisible();
    await expect(scDialog.getByText(/Simulated self-check passed/)).toBeVisible({ timeout: 5000 });
    await page.keyboard.press('Escape');
    await expect(scDialog).toBeHidden();

    const openAccessory = async (name: string) => {
      const tab = page.getByRole('tab', { name, exact: true });
      if (await tab.isVisible()) {
        await tab.click();
        return;
      }
      await page.getByRole('button', { name: /^(Accessories \(\d+\)|Peltier|Cell Changer|Autosampler|Sipper|Stirrer)$/ }).click();
      await page.getByRole('menuitem', { name, exact: true }).click();
    };

    // Peltier panel: turn Peltier On and verify controlling state
    await openAccessory('Peltier');
    await expect(page.getByText('Temperature Setpoint')).toBeVisible();
    await page.getByRole('button', { name: 'Peltier On' }).click();
    await expect(page.getByRole('button', { name: 'Peltier Off' })).toBeVisible();

    // Cell Changer panel: move to Cell 3, run Calibration scan, and save via ES dialog directly from /instrument (R4 P1-01, P1-02)
    await openAccessory('Cell Changer');
    await page.getByRole('button', { name: 'Cell 3', exact: true }).click();
    await expect(page.getByText('Active: Cell 3')).toBeVisible();
    await page.getByRole('tab', { name: 'Calibration' }).click();
    await page.getByRole('button', { name: 'Start Scan' }).click();
    await expect(page.getByText('6 peaks detected')).toBeVisible();
    await page.getByRole('button', { name: 'Save Calibration (ES)' }).click();
    const calSignDialog = page.getByRole('dialog');
    await expect(calSignDialog.getByText(/ES Electronic Signature · Save Cell Changer Calibration/)).toBeVisible();
    await expect(calSignDialog.getByRole('textbox', { name: 'Password' })).toHaveValue('');
    await calSignDialog.getByRole('textbox', { name: 'Password' }).fill('lab-es-2026');
    await calSignDialog.getByRole('button', { name: 'Verify & Sign' }).click();
    await expect(page.getByText('Cell Changer calibration saved')).toBeVisible();

    // Autosampler panel: Goto Position and Set Depth
    await openAccessory('Autosampler');
    await expect(page.getByText('Tray Layout')).toBeVisible();
    await page.getByRole('tab', { name: 'Goto Position', exact: true }).click();
    await page.getByRole('button', { name: '5', exact: true }).click();
    await expect(page.getByText('Active: Pos 5')).toBeVisible();
    await page.getByRole('tab', { name: 'Set Depth', exact: true }).click();
    await page.getByRole('button', { name: 'Apply Depth', exact: true }).click();
    await expect(page.getByText(/Probe depth set to/)).toBeVisible();

    // IPV dialog from Overview: perform via ES and verify password field is cleared on 2nd signature (R4 P1-01, P1-04)
    await page.getByRole('tab', { name: 'Overview', exact: true }).click();
    await page.getByRole('button', { name: 'IPV Settings', exact: true }).click();
    const ipvDialog = page.getByRole('dialog', { name: /Instrument Performance Verification/ });
    await expect(ipvDialog).toBeVisible();
    await ipvDialog.getByRole('button', { name: 'Perform (ES)', exact: true }).click();
    await expect(ipvDialog).toBeHidden();
    const ipvSignDialog = page.getByRole('dialog');
    await expect(ipvSignDialog.getByText(/ES Electronic Signature · Perform Instrument IPV/)).toBeVisible();
    await expect(ipvSignDialog.getByRole('textbox', { name: 'Password' })).toHaveValue('');
    await ipvSignDialog.getByRole('textbox', { name: 'Password' }).fill('lab-es-2026');
    await ipvSignDialog.getByRole('button', { name: 'Verify & Sign' }).click();
    await expect(page.getByText(/passed/)).toBeVisible();

    // Sipper & Stirrer panels
    await openAccessory('Sipper');
    await page.getByRole('button', { name: 'Fill', exact: true }).click();
    await expect(page.getByText('Sipper sample fill completed')).toBeVisible();

    await openAccessory('Stirrer');
    await page.getByRole('button', { name: 'High', exact: true }).click();
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(page.getByText('Active: High')).toBeVisible();

    // Toggle Dark theme and Compact density to verify zero runtime errors
    await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    await page.getByRole('button', { name: 'Switch to compact density' }).click();
    await expect(page.getByRole('button', { name: 'Switch to standard density' })).toBeVisible();

    // Verify Esc-closed Self-Check recorded exactly one Audit Trail entry (P1-02)
    // and cross-module navigation preserves unsaved Manual Control draft (R3 P2-02)
    await page.getByRole('tab', { name: 'Manual Control', exact: true }).click();
    await page.getByRole('switch', { name: 'Alignment Mode (0 nm)' }).click();
    await page.getByLabel('Wavelength').fill('399');
    await expect(page.getByText('Modified')).toBeVisible();

    await page.getByRole('link', { name: 'Audit Trail', exact: true }).click();
    await expect(page.getByText('System Self-Check (Simulated)')).toHaveCount(1);

    await page.getByRole('link', { name: 'Instrument', exact: true }).click();
    await expect(page.getByLabel('Wavelength')).toHaveValue('399');
    await expect(page.getByText('Modified')).toBeVisible();

    // Right-clicking another instrument and cancelling menu with Esc preserves draft (R5 P2-01)
    await page.getByRole('button', { name: /Lambda 35 Peak · QC-2/ }).click({ button: 'right' });
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Wavelength')).toHaveValue('399');
    await expect(page.getByText('Modified')).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
