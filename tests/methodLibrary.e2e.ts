import { expect, test, type Page } from '@playwright/test';

async function checkSplitters(page: Page) {
  const handles = page.locator('.uv-resize-handle:visible');
  await expect(handles).toHaveCount(2);
  for (const index of [0, 1]) {
    const handle = handles.nth(index);
    await expect(handle).toHaveCSS('width', '1px');
    const box = (await handle.boundingBox())!;
    const direction = index === 0 ? 1 : -1;
    const x = box.x + box.width / 2 + direction * 3;
    const y = box.y + 15;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + direction * 24, y, { steps: 5 });
    await page.mouse.up();
    await expect.poll(async () => ((await handle.boundingBox())!.x - box.x) * direction).toBeGreaterThan(15);
  }
}

test('method library and editor keep thin, draggable splitters', async ({ page }) => {
  await page.goto('/');
  const tabs = page.getByRole('navigation', { name: 'Open workspaces' });
  await tabs.getByRole('button', { name: 'Methods', exact: true }).click();
  await checkSplitters(page);
  await expect(page.locator('.wb-grid .ag-root-wrapper:visible')).toHaveCSS('border-left-width', '0px');
  for (const width of [1440, 1080]) {
    await page.setViewportSize({ width, height: 900 });
    const toolbar = page.getByRole('search').locator('..');
    const height = (await toolbar.boundingBox())!.height;
    for (const name of ['Library Folders', 'Method Inspector']) {
      await expect(page.getByRole('heading', { name }).locator('..')).toHaveCSS('height', `${height}px`);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await tabs.getByRole('button', { name: /^DNA_Purity/ }).click();
  await checkSplitters(page);
});

test('side widths survive collapse and reload independently and reset on double-click', async ({ page }) => {
  page.on('pageerror', error => { throw error; });
  await page.goto('/');
  const tabs = page.getByRole('navigation', { name: 'Open workspaces' });
  const library = tabs.getByRole('button', { name: 'Methods', exact: true });
  const editor = tabs.getByRole('button', { name: /^DNA_Purity/ });
  const handles = page.locator('.uv-resize-handle:visible');
  const widths = () => handles.evaluateAll(elements => elements.map((element, index) => {
    const panel = index === 0 ? element.previousElementSibling : element.nextElementSibling;
    return Math.round(panel!.getBoundingClientRect().width);
  }));

  await library.click();
  const folders = page.getByRole('button', { name: 'Hide library folders' });
  const search = page.getByRole('searchbox', { name: 'Search methods' });
  await expect(page.getByRole('button', { name: 'Hide method inspector' })).toHaveCount(1);
  expect((await folders.boundingBox())!.x).toBeLessThan((await search.boundingBox())!.x);
  await checkSplitters(page);
  const libraryWidths = await widths();
  for (const name of ['library folders', 'method inspector']) {
    await page.getByRole('button', { name: 'Hide ' + name }).click();
    await expect(handles).toHaveCount(1);
    await page.getByRole('button', { name: 'Show ' + name }).click();
    await expect.poll(widths).toEqual(libraryWidths);
  }
  await editor.click();
  await expect.poll(widths).toEqual([240, 320]);
  const dockTabs = page.locator('.MuiTabs-root').filter({ has: page.getByRole('tab', { name: 'Preview' }) });
  const headerHeight = (await dockTabs.locator('..').boundingBox())!.height;
  await expect(page.getByText('Method Sections', { exact: true }).locator('..')).toHaveCSS('height', `${headerHeight}px`);
  await checkSplitters(page);
  const editorWidths = await widths();
  const sections = page.getByRole('button', { name: 'Hide method sections' });
  expect((await sections.boundingBox())!.x).toBeLessThan((await handles.first().boundingBox())!.x);
  await sections.click();
  await expect(handles).toHaveCount(1);
  await page.getByRole('button', { name: 'Show method sections' }).click();
  await expect.poll(widths).toEqual(editorWidths);

  await page.reload();
  await library.click();
  await expect.poll(widths).toEqual(libraryWidths);
  await editor.click();
  await expect.poll(widths).toEqual(editorWidths);
  for (const [tab, defaults] of [[editor, [240, 320]], [library, [244, 310]]] as const) {
    await tab.click();
    for (const handle of await handles.all()) await handle.dblclick();
    await expect.poll(widths).toEqual(defaults);
  }
});
