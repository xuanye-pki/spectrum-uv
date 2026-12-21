import { expect, test } from '@playwright/test';

test.describe('Tasks & Results Workspace E2E', () => {
  test('navigates to /tasks, switches all 6 result tables, verifies temperature columns and bidirectional spectrum/peak linkage', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/#/tasks');
    await expect(page.getByRole('heading', { name: 'Tasks & Results' })).toBeVisible();

    // Verify seeded task is selected and shows PTCK measured temperature columns in AG Grid
    await expect(page.getByRole('button', { name: /DNA_Purity_Batch_20261218/ })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'ActualTemp (°C)' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'CalcTemp (°C)' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Monitor' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Peltier Probe (°C)' })).toBeVisible();

    // Verify SampleResult routed equation pill and bidirectional result row -> spectrum highlight
    const activeSpectrumPill = page.locator('[data-active-spectrum]');
    await expect(activeSpectrumPill).toBeVisible();
    const firstLabel = await activeSpectrumPill.textContent();

    await page.getByRole('gridcell', { name: 'Sample_2', exact: true }).click();
    await expect(activeSpectrumPill).toHaveText('Sample_2');
    expect(firstLabel).not.toBe('Sample_2');

    // Verify Peak Table row click highlights peak on Spectrum Chart and clears cleanly
    const peakGrid = page.locator('.wb-grid').nth(1);
    await expect(peakGrid.getByRole('row').nth(1)).toBeVisible();
    await peakGrid.getByRole('row').nth(1).click();
    await expect(page.locator('[data-highlighted-peak]')).toBeVisible();
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page.locator('[data-highlighted-peak]')).toHaveCount(0);

    // Switch through all 6 result tables driven by analyzeEquationTargetTable
    const tables: Array<{ tab: string; routedPill: string }> = [
      { tab: 'Standard Results', routedPill: 'Std_A260' },
      { tab: 'Sample Replicates', routedPill: 'Rep_A260' },
      { tab: 'Standard Replicates', routedPill: 'StdRep_A260' },
      { tab: 'Sample Custom', routedPill: 'Mean_Sample_A260' },
      { tab: 'Standard Custom', routedPill: 'Mean_Std_A260' },
      { tab: 'Sample Results', routedPill: 'Purity_260_280' },
    ];

    for (const item of tables) {
      await page.getByRole('tab', { name: new RegExp(`^${item.tab}`) }).click();
      await expect(page.getByText(new RegExp(`fx ${item.routedPill}`))).toBeVisible();
    }

    // Verify Routing dock tab jumps directly to SampleCustom
    await page.getByRole('tab', { name: /^Routing/ }).click();
    await page.getByText('SampleCustom', { exact: true }).first().click();
    await expect(page.getByRole('tab', { name: /^Sample Custom/ })).toHaveAttribute('aria-selected', 'true');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('executes Method -> Task closed loop from /methods and Run Method dialog, plus lifecycle & theme/density checks', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Launch task directly from Method Workbench (Start acquisition F5) -> Open Tasks
    await page.goto('/');
    await page.getByRole('button', { name: 'Start acquisition (F5)' }).click();
    await expect(page.getByText(/Running "DNA_Purity_260_280"/)).toBeVisible();
    await page.getByRole('button', { name: 'Open Tasks' }).click();

    await expect(page).toHaveURL(/\/tasks$/);
    await expect(page.getByRole('heading', { name: 'Tasks & Results' })).toBeVisible();
    await expect(page.getByRole('button', { name: /DNA_Purity_260_280_Run_/ }).first()).toBeVisible();

    // 2. Launch PTCK Thermal Denaturation task from Run Method dialog
    await page.getByRole('button', { name: 'Run Method' }).click();
    const dialog = page.getByRole('dialog', { name: 'Run Method' });
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Method').click();
    await page.getByRole('option', { name: /Oligo_Tm_Ramp_260/ }).click();
    await dialog.getByLabel('Task Name').fill('E2E_Thermal_PTCK_Run');
    await dialog.getByRole('button', { name: 'Start Task' }).click();
    await expect(dialog).toHaveCount(0);

    // Wait for simulated run to reach Complete
    const newTaskItem = page.getByRole('button', { name: /E2E_Thermal_PTCK_Run/ }).first();
    await expect(newTaskItem).toBeVisible();
    await expect(newTaskItem.getByText('Complete')).toBeVisible({ timeout: 5000 });

    // Verify Review -> Approve semantic lifecycle transitions
    await page.getByRole('button', { name: 'Review', exact: true }).click();
    await expect(newTaskItem.getByText('Reviewed')).toBeVisible();
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(newTaskItem.getByText('Approved')).toBeVisible();

    // Verify Light/Dark and Standard/Compact toggles on /tasks with zero console errors
    await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    await expect(page.locator('.wb-shell')).toHaveAttribute('data-theme', 'dark');

    await page.getByRole('button', { name: 'Switch to compact density' }).click();
    await expect(page.locator('.wb-shell')).toHaveAttribute('data-density', 'compact');

    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await expect(page.locator('.wb-shell')).toHaveAttribute('data-theme', 'light');

    await page.getByRole('button', { name: 'Switch to standard density' }).click();
    await expect(page.locator('.wb-shell')).toHaveAttribute('data-density', 'standard');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});

test('task queue and execution dock remember widths independently', async ({ page }) => {
  page.on('pageerror', error => { throw error; });
  await page.goto('/#/tasks');
  const handles = page.locator('.uv-resize-handle:visible');
  await expect(handles).toHaveCount(2);
  const queue = page.getByRole('button', { name: 'Hide task queue' });
  const title = page.getByRole('heading', { name: 'Tasks & Results' });
  expect((await queue.boundingBox())!.x).toBeLessThan((await title.boundingBox())!.x);
  const tabs = page.locator('.MuiTabs-root').filter({ has: page.getByRole('tab', { name: 'Execution Log' }) });
  const height = (await tabs.locator('..').boundingBox())!.height;
  await expect(page.getByText('Task Queue', { exact: true }).locator('..')).toHaveCSS('height', `${height}px`);
  const widths = () => handles.evaluateAll(elements => elements.map((element, index) =>
    (index ? element.nextElementSibling : element.previousElementSibling)!.clientWidth));
  for (const [index, name] of ['task queue', 'execution dock'].entries()) {
    const handle = handles.nth(index);
    await expect(handle).toHaveCSS('width', '1px');
    const before = await widths();
    await handle.press(index ? 'ArrowLeft' : 'ArrowRight');
    await expect.poll(async () => (await widths())[index]).toBeGreaterThan(before[index]);
    const resized = await widths();
    await page.getByRole('button', { name: 'Hide ' + name }).click();
    await expect(handles).toHaveCount(1);
    await page.getByRole('button', { name: 'Show ' + name }).click();
    await expect.poll(widths).toEqual(resized);
  }
  const saved = await widths();
  await page.reload();
  await expect.poll(widths).toEqual(saved);
  for (const handle of await handles.all()) await handle.dblclick();
  await expect.poll(widths).toEqual([285, 300]);
});
