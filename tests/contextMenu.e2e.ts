import { expect, test, type Locator } from '@playwright/test';

test('close workspace tabs by visible order and keep Methods pinned', async ({ page }, info) => {
  page.on('pageerror', error => { throw error; });
  await page.goto('/#/tasks');
  await expect(page.getByRole('heading', { name: 'Tasks & Results' })).toBeVisible();
  const strip = page.getByRole('navigation', { name: 'Open workspaces' });
  const tab = (name: RegExp) => strip.getByRole('button', { name });
  const command = (name: string) => page.getByRole('menuitem', { name, exact: true });
  const methods = tab(/^Methods$/);
  const dna = tab(/^DNA_Purity/);
  const protein = tab(/^Protein_BCA/);
  const tasks = tab(/^Tasks$/);
  await expect(tasks).toHaveAttribute('aria-current', 'page');
  await tasks.click({ button: 'right' });
  await expect(command('Close to the Right')).toBeDisabled();
  await protein.click({ button: 'right' });
  await expect(command('Close to the Right')).toBeEnabled();
  await expect(tasks).toHaveAttribute('aria-current', 'page');
  await page.screenshot({ path: info.outputPath('tabs-light.png') });
  await command('Close to the Right').click();
  await expect(tasks).toHaveCount(0);
  await expect(protein).toHaveAttribute('aria-current', 'page');
  await dna.press('Shift+F10');
  await command('Close Others').click();
  await expect(protein).toHaveCount(0);
  await expect(dna).toHaveAttribute('aria-current', 'page');
  await dna.click({ button: 'right' });
  await expect(command('Close Others')).toBeDisabled();
  await command('Close').click();
  await expect(methods).toHaveAttribute('aria-current', 'page');
  await expect(strip.getByRole('button')).toHaveCount(1);
  await methods.press('Shift+F10');
  await expect(command('Close All')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();

  await page.reload();
  await page.getByLabel('Switch to dark theme').click();
  await page.getByText('Standard', { exact: true }).first().click();
  await methods.click({ button: 'right' });
  await expect(command('Close')).toBeDisabled();
  await expect(command('Close All')).toBeEnabled();
  await page.screenshot({ path: info.outputPath('tabs-dark.png') });
  await command('Close All').click();
  await expect(strip.getByRole('button')).toHaveCount(1);
  await expect(methods).toHaveAttribute('aria-current', 'page');
});

test('reserve native context menus for editing and selected text', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Spectrum UV/);
  await page.getByRole('navigation', { name: 'Open workspaces' })
    .getByRole('button', { name: 'Methods', exact: true }).click();

  const allowsMenu = (locator: Locator, select = false) => locator.evaluate((element, select) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    if (select) {
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
    }
    const rect = range.getBoundingClientRect();
    return element.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, button: 2, clientX: rect.left + 2, clientY: rect.top + 2,
    }));
  }, select);

  const command = page.getByRole('button', { name: 'New Method', exact: true });
  await expect(command).toBeVisible();
  expect(await allowsMenu(command)).toBe(false);
  expect(await allowsMenu(page.getByPlaceholder('e.g., DNA, USP, 365+'))).toBe(true);
  expect(await allowsMenu(page.getByLabel('Current folder path'), true)).toBe(true);
  expect(await allowsMenu(command)).toBe(false);

  await page.getByRole('treeitem').first().click({ button: 'right' });
  await expect(page.getByRole('menuitem').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem').first()).toBeHidden();
  await page.getByRole('gridcell', { name: 'Draft' }).first().click({ button: 'right' });
  await expect(page.getByRole('menuitem').first()).toBeVisible();
});

test('retarget menus across methods and folders without an intervening click', async ({ page }, info) => {
  page.on('pageerror', error => { throw error; });
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Open workspaces' })
    .getByRole('button', { name: 'Methods', exact: true }).click();

  const menu = page.getByRole('menu');
  const rows = page.getByRole('row').filter({ has: page.getByRole('gridcell') });
  const rightClick = async (locator: Locator, x = 8) => {
    await locator.click({ button: 'right', position: { x, y: 10 }, timeout: 4000 });
    await expect(menu).toHaveCount(1);
    await expect(menu).toBeVisible();
  };
  const cell = (index: number) => rows.nth(index).getByRole('gridcell').nth(1);
  await rightClick(cell(0), 40);
  const initial = (await menu.boundingBox())!;
  await rightClick(cell(0));
  await expect.poll(async () => (await menu.boundingBox())?.x).not.toBe(initial.x);
  const first = (await menu.boundingBox())!;
  await rightClick(cell(1));
  await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect.poll(async () => (await menu.boundingBox())?.y).not.toBe(first.y);
  await page.screenshot({ path: info.outputPath('method.png') });

  const folders = page.getByRole('treeitem');
  await rightClick(folders.first());
  await expect(menu.getByText('Rename')).toBeVisible();
  await rightClick(folders.nth(1), 3);
  await menu.getByText('Rename').click();
  await expect(page.getByLabel('Rename folder Pharmacopoeia (USP / EP)')).toBeFocused();
  await page.keyboard.press('Escape');

  await page.getByLabel('Switch to dark theme').click();
  await page.getByText('Standard', { exact: true }).first().click();
  await rightClick(folders.first());
  await page.screenshot({ path: info.outputPath('folder.png') });
  await page.getByRole('grid').click({ button: 'right', position: { x: 12, y: 480 }, timeout: 4000 });
  await expect(menu).toBeHidden();
  await cell(0).focus();
  await page.keyboard.press('Shift+F10');
  await expect(menu.getByRole('menuitem', { name: 'Open Method' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(cell(0)).toBeFocused();
});
